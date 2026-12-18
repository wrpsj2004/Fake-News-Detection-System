"""Search training settings for WangchanBERTa (combined data), several seeds each.

The current model (models/wangchanberta_v2) was trained once: 3 epochs,
learning rate 3e-5, no class weights, seed 42. Its weak spot is real news
from AFNC (real recall ~80%). This script tries other settings and seeds:

- Every run keeps the epoch with the best validation F1 macro.
- A setting is chosen by its mean validation F1 macro over seeds only.
  Test numbers are recorded for every run but never used to choose.
- The best run of the chosen setting is saved to models/wangchanberta_v3.
  models/wangchanberta_v2 (used by the app) is not touched.

Results go to reports/tuning_runs.csv after every run, so the search can be
stopped and resumed: runs already in the file are skipped.

Run from the project root:
    python src/tune_wangchanberta.py            # the full search
    python src/tune_wangchanberta.py --time     # time 100 training steps only
"""

import argparse
import random
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from sklearn.metrics import accuracy_score, f1_score, recall_score
from sklearn.model_selection import train_test_split
from torch.utils.data import DataLoader
from transformers import (
    AutoModelForSequenceClassification,
    AutoTokenizer,
    get_linear_schedule_with_warmup,
)

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from backend.evidence import strip_verdict  # noqa: E402
from backend.predictor import MAX_LENGTH, preprocess_text  # noqa: E402

MODEL_NAME = "airesearch/wangchanberta-base-att-spm-uncased"
BASE_PATH = Path("data/processed/clean_dataset.csv")
AFNC_PATH = Path("data/processed/afnc_new.csv")
OUT_DIR = Path("models/wangchanberta_v3")
RUNS_REPORT = Path("reports/tuning_runs.csv")
SUMMARY_REPORT = Path("reports/tuning_summary.csv")

BATCH_SIZE = 16
WEIGHT_DECAY = 0.01
WARMUP_RATIO = 0.1

# (name, epochs, learning rate, class weights). "v2" repeats the current recipe.
SETTINGS = [
    ("v2", 3, 3e-5, False),
    ("v2+weights", 3, 3e-5, True),
    ("5ep", 5, 2e-5, False),
    ("5ep+weights", 5, 2e-5, True),
    ("5ep-3e-5", 5, 3e-5, False),
    ("5ep-3e-5+weights", 5, 3e-5, True),
]
SEEDS = [42, 7, 2024]

label_mapping = {"ข่าวปลอม": 0, "ข่าวจริง": 1}   # 0 = fake, 1 = real


def set_seed(seed):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.cuda.manual_seed_all(seed)


# ==========================================
# 1. DATA: the same splits as src/train_wangchanberta_combined.py
# ==========================================

def load_and_split(path, source):
    df = pd.read_csv(path).dropna(subset=["Title", "Verification_Status"]).copy()
    df["Title"] = df["Title"].map(strip_verdict)
    df["Label"] = df["Verification_Status"].map(label_mapping).astype(int)
    df["Text"] = df["Title"].apply(preprocess_text)
    df["Source"] = source
    train, test = train_test_split(df, test_size=0.20, random_state=42, stratify=df["Label"])
    train, val = train_test_split(train, test_size=0.10, random_state=42, stratify=train["Label"])
    return train, val, test


parts = [load_and_split(BASE_PATH, "base"), load_and_split(AFNC_PATH, "afnc")]
train_df, val_df, test_df = (pd.concat(p, ignore_index=True) for p in zip(*parts))

device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
# fp16 (autocast) ช้ากว่า fp32 ราว 5 เท่าบน GTX 1650 จึงเทรนแบบ fp32
use_amp = False
tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME)


def encode(frame):
    enc = tokenizer(frame["Text"].tolist(), truncation=True, max_length=MAX_LENGTH)
    return [
        {"input_ids": enc["input_ids"][i], "attention_mask": enc["attention_mask"][i], "labels": int(y)}
        for i, y in enumerate(frame["Label"].tolist())
    ]


def collate(batch):
    padded = tokenizer.pad(
        [{"input_ids": b["input_ids"], "attention_mask": b["attention_mask"]} for b in batch],
        return_tensors="pt",
    )
    padded["labels"] = torch.tensor([b["labels"] for b in batch])
    return padded


train_items, val_items, test_items = encode(train_df), encode(val_df), encode(test_df)


def loader(items, shuffle, seed=None):
    gen = torch.Generator().manual_seed(seed) if shuffle else None
    return DataLoader(items, batch_size=BATCH_SIZE, shuffle=shuffle, collate_fn=collate, generator=gen)


val_loader, test_loader = loader(val_items, False), loader(test_items, False)


# ==========================================
# 2. TRAIN AND EVALUATE
# ==========================================

def fake_probability(model, data):
    model.eval()
    out = []
    with torch.no_grad():
        for batch in data:
            batch = {k: v.to(device) for k, v in batch.items() if k != "labels"}
            with torch.autocast(device_type=device.type, dtype=torch.float16, enabled=use_amp):
                logits = model(**batch).logits
            out.extend(torch.softmax(logits.float(), dim=-1)[:, 0].cpu().tolist())
    return np.array(out)


def scores(frame, p_fake, prefix):
    """Metrics at P(fake) >= 0.5, overall and for AFNC headlines only."""
    y = frame["Label"].to_numpy()
    pred = np.where(p_fake >= 0.5, 0, 1)
    afnc = (frame["Source"] == "afnc").to_numpy()
    return {
        f"{prefix}_Accuracy": accuracy_score(y, pred),
        f"{prefix}_F1_Macro": f1_score(y, pred, average="macro"),
        f"{prefix}_Fake_Recall": recall_score(y, pred, pos_label=0),
        f"{prefix}_Real_Recall": recall_score(y, pred, pos_label=1),
        f"{prefix}_AFNC_Accuracy": accuracy_score(y[afnc], pred[afnc]),
        f"{prefix}_AFNC_Real_Recall": recall_score(y[afnc], pred[afnc], pos_label=1),
    }


def train_run(epochs, lr, weighted, seed, max_steps=None):
    """Returns (metrics of the best-validation epoch, its state dict on CPU)."""
    set_seed(seed)
    model = AutoModelForSequenceClassification.from_pretrained(
        MODEL_NAME, num_labels=2,
        id2label={0: "ข่าวปลอม", 1: "ข่าวจริง"}, label2id=label_mapping,
    ).to(device)

    no_decay = ["bias", "LayerNorm.weight"]
    optimizer = torch.optim.AdamW([
        {"params": [p for n, p in model.named_parameters() if not any(nd in n for nd in no_decay)],
         "weight_decay": WEIGHT_DECAY},
        {"params": [p for n, p in model.named_parameters() if any(nd in n for nd in no_decay)],
         "weight_decay": 0.0},
    ], lr=lr)
    train_loader = loader(train_items, True, seed)
    total_steps = len(train_loader) * epochs
    scheduler = get_linear_schedule_with_warmup(optimizer, int(total_steps * WARMUP_RATIO), total_steps)
    scaler = torch.amp.GradScaler("cuda", enabled=use_amp)

    # น้ำหนักแบบ balanced: n / (2 * จำนวนของคลาสนั้น) ข่าวจริงที่มีน้อยกว่าได้น้ำหนักมากกว่า
    counts = np.bincount(train_df["Label"], minlength=2)
    weight = torch.tensor(len(train_df) / (2 * counts), dtype=torch.float, device=device) if weighted else None
    loss_fn = torch.nn.CrossEntropyLoss(weight=weight)

    best, best_state = None, None
    for epoch in range(1, epochs + 1):
        model.train()
        start, total_loss = time.time(), 0.0
        for step, batch in enumerate(train_loader, 1):
            batch = {k: v.to(device) for k, v in batch.items()}
            labels = batch.pop("labels")
            optimizer.zero_grad()
            with torch.autocast(device_type=device.type, dtype=torch.float16, enabled=use_amp):
                logits = model(**batch).logits
            loss = loss_fn(logits.float(), labels)
            scaler.scale(loss).backward()
            scaler.unscale_(optimizer)
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            scaler.step(optimizer)
            scaler.update()
            scheduler.step()
            total_loss += loss.item()
            if max_steps and step >= max_steps:
                elapsed = time.time() - start
                print(f"{step} steps in {elapsed:.0f}s → epoch ≈ {elapsed / step * len(train_loader) / 60:.1f} min "
                      f"({len(train_loader)} steps)")
                return None, None

        row = {"Epoch": epoch, "Train_Loss": total_loss / len(train_loader),
               **scores(val_df, fake_probability(model, val_loader), "Val"),
               **scores(test_df, fake_probability(model, test_loader), "Test")}
        print(f"    epoch {epoch}/{epochs} loss {row['Train_Loss']:.4f} "
              f"val F1 {row['Val_F1_Macro'] * 100:.2f}% acc {row['Val_Accuracy'] * 100:.2f}% "
              f"AFNC real {row['Val_AFNC_Real_Recall'] * 100:.1f}% | {time.time() - start:.0f}s", flush=True)
        if best is None or row["Val_F1_Macro"] > best["Val_F1_Macro"]:
            best = row
            best_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}

    del model, optimizer
    torch.cuda.empty_cache()
    return best, best_state


# ==========================================
# 3. SEARCH
# ==========================================

args = argparse.ArgumentParser()
args.add_argument("--time", action="store_true", help="time 100 training steps and stop")
args = args.parse_args()

print(f"Device: {device} · train {len(train_df)} · val {len(val_df)} · test {len(test_df)}")
if args.time:
    train_run(3, 3e-5, False, 42, max_steps=100)
    sys.exit()

done = pd.read_csv(RUNS_REPORT) if RUNS_REPORT.exists() else pd.DataFrame()
runs = done.to_dict("records")
for name, epochs, lr, weighted in SETTINGS:
    for seed in SEEDS:
        if any(r["Setting"] == name and r["Seed"] == seed for r in runs):
            continue
        print(f"\n[{name}] epochs={epochs} lr={lr} weights={weighted} seed={seed}", flush=True)
        best, state = train_run(epochs, lr, weighted, seed)
        runs.append({"Setting": name, "Epochs": epochs, "LR": lr, "Class_Weights": weighted,
                     "Seed": seed, "Best_Epoch": best.pop("Epoch"), **best})
        pd.DataFrame(runs).to_csv(RUNS_REPORT, index=False, encoding="utf-8-sig")
        # เก็บไฟล์โมเดลของทุก run ไว้ไม่ไหว (ราว 400 MB ต่อ run) จึงเก็บแค่ state ล่าสุดชั่วคราว
        torch.save(state, OUT_DIR.with_name(f"tuning_{name}_{seed}.pt"))

# ==========================================
# 4. CHOOSE ON VALIDATION, SAVE THE BEST RUN
# ==========================================

runs = pd.DataFrame(runs)
metric_cols = [c for c in runs.columns if c.startswith(("Val_", "Test_"))]
summary = runs.groupby("Setting", sort=False)[metric_cols].agg(["mean", "std"])
summary.columns = [f"{c}_{s}" for c, s in summary.columns]
summary.to_csv(SUMMARY_REPORT, encoding="utf-8-sig")

chosen = summary["Val_F1_Macro_mean"].idxmax()
best_run = runs[runs["Setting"] == chosen].sort_values("Val_F1_Macro", ascending=False).iloc[0]

model = AutoModelForSequenceClassification.from_pretrained(
    MODEL_NAME, num_labels=2, id2label={0: "ข่าวปลอม", 1: "ข่าวจริง"}, label2id=label_mapping,
)
model.load_state_dict(torch.load(OUT_DIR.with_name(f"tuning_{chosen}_{int(best_run['Seed'])}.pt")))
OUT_DIR.mkdir(parents=True, exist_ok=True)
model.save_pretrained(OUT_DIR)
tokenizer.save_pretrained(OUT_DIR)

pd.set_option("display.width", 200)
show = ["Val_F1_Macro", "Val_Accuracy", "Val_AFNC_Real_Recall",
        "Test_Accuracy", "Test_F1_Macro", "Test_Real_Recall", "Test_AFNC_Accuracy", "Test_AFNC_Real_Recall"]
print("\nMEAN ± SD OVER SEEDS")
for setting, row in summary.iterrows():
    print(f"{setting:<12} " + " · ".join(
        f"{c} {row[c + '_mean'] * 100:.2f}±{row[c + '_std'] * 100:.2f}" for c in show))
print(f"\nChosen on validation: {chosen} (seed {int(best_run['Seed'])}, epoch {int(best_run['Best_Epoch'])})")
print(f"Saved {OUT_DIR}, {RUNS_REPORT}, {SUMMARY_REPORT}")
