import gc
import random
import re
import time

import numpy as np
import pandas as pd
import torch

from pathlib import Path
from torch.utils.data import DataLoader
from sklearn.model_selection import train_test_split
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix
)
from transformers import (
    AutoTokenizer,
    AutoModelForSequenceClassification,
    get_linear_schedule_with_warmup
)

# ==========================================
# 1. CONFIG
# ==========================================

MODEL_NAME = "airesearch/wangchanberta-base-att-spm-uncased"

INPUT_PATH = Path("data/processed/clean_dataset.csv")
OUTPUT_DIR = Path("models/wangchanberta_ensemble")
REPORT_DIR = Path("reports")

# โมเดลที่เทรนไว้แล้ว (train_wangchanberta.py, seed 42, LR 3e-5)
# นำมารวมใน ensemble โดยไม่ต้องเทรนใหม่
EXISTING_MODELS = {
    "WangchanBERTa seed 42 (train_wangchanberta.py)": Path("models/wangchanberta")
}

SEEDS = [7, 2024]
MAX_LENGTH = 128
BATCH_SIZE = 16
EPOCHS = 3
LEARNING_RATE = 3e-5
WEIGHT_DECAY = 0.01
WARMUP_RATIO = 0.1

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
REPORT_DIR.mkdir(parents=True, exist_ok=True)

# Label mapping (เหมือน prepare_features.py)
# 0 = ข่าวปลอม
# 1 = ข่าวจริง
label_mapping = {"ข่าวปลอม": 0, "ข่าวจริง": 1}
target_names = ["ข่าวปลอม", "ข่าวจริง"]


def set_seed(seed):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.cuda.manual_seed_all(seed)


def preprocess_text(text):
    # WangchanBERTa (uncased) ใช้ตัวพิมพ์เล็ก และแทนช่องว่างด้วย <_>
    text = str(text).strip().lower()
    text = re.sub(r"\s+", " ", text)
    return text.replace(" ", "<_>")


device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
use_amp = device.type == "cuda"

print("=" * 60)
print("THAI FAKE NEWS - WANGCHANBERTA SEED ENSEMBLE")
print("=" * 60)
print("Device:", device)
print("Seeds:", SEEDS, "| Epochs:", EPOCHS, "| LR:", LEARNING_RATE)

# ==========================================
# 2. LOAD DATA AND SPLIT
# ==========================================

df = pd.read_csv(INPUT_PATH)
df = df.dropna(subset=["Title", "Verification_Status"]).copy()
df["Label"] = df["Verification_Status"].map(label_mapping)

if df["Label"].isna().any():
    raise ValueError("พบ Label ที่ไม่อยู่ใน label_mapping")

df["Label"] = df["Label"].astype(int)
df["Text"] = df["Title"].apply(preprocess_text)

# ใช้การแบ่งข้อมูลแบบเดียวกับ prepare_features.py และ train_wangchanberta.py
train_df, test_df = train_test_split(
    df,
    test_size=0.20,
    random_state=42,
    stratify=df["Label"]
)

train_df, val_df = train_test_split(
    train_df,
    test_size=0.10,
    random_state=42,
    stratify=train_df["Label"]
)

print("\nTrain Samples:", len(train_df))
print("Validation Samples:", len(val_df))
print("Test Samples:", len(test_df))

# ==========================================
# 3. TOKENIZER AND DATALOADERS
# ==========================================

tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME)


def build_items(frame):
    encodings = tokenizer(
        frame["Text"].tolist(),
        truncation=True,
        max_length=MAX_LENGTH
    )
    return [
        {
            "input_ids": encodings["input_ids"][i],
            "attention_mask": encodings["attention_mask"][i],
            "labels": int(label)
        }
        for i, label in enumerate(frame["Label"].tolist())
    ]


def collate(batch):
    padded = tokenizer.pad(
        [
            {
                "input_ids": b["input_ids"],
                "attention_mask": b["attention_mask"]
            }
            for b in batch
        ],
        return_tensors="pt"
    )
    padded["labels"] = torch.tensor([b["labels"] for b in batch])
    return padded


train_items = build_items(train_df)
val_loader = DataLoader(
    build_items(val_df), batch_size=BATCH_SIZE,
    shuffle=False, collate_fn=collate
)
test_loader = DataLoader(
    build_items(test_df), batch_size=BATCH_SIZE,
    shuffle=False, collate_fn=collate
)

y_val = val_df["Label"].to_numpy()
y_test = test_df["Label"].to_numpy()


def predict_proba(model, loader):
    model.eval()
    probs = []
    with torch.no_grad():
        for batch in loader:
            batch = {k: v.to(device) for k, v in batch.items()}
            with torch.autocast(
                device_type=device.type,
                dtype=torch.float16,
                enabled=use_amp
            ):
                logits = model(**batch).logits
            probs.append(torch.softmax(logits.float(), dim=-1).cpu().numpy())
    return np.concatenate(probs)


# ==========================================
# 4. TRAIN ONE MODEL PER SEED
# ==========================================

summary = []
val_probs_all = []
test_probs_all = []

for name, model_dir in EXISTING_MODELS.items():
    model = AutoModelForSequenceClassification.from_pretrained(
        model_dir
    ).to(device)

    val_probs = predict_proba(model, val_loader)
    test_probs = predict_proba(model, test_loader)
    val_probs_all.append(val_probs)
    test_probs_all.append(test_probs)

    val_acc = accuracy_score(y_val, val_probs.argmax(axis=1))
    test_acc = accuracy_score(y_test, test_probs.argmax(axis=1))

    print(
        f"\nLoaded {name} | val acc {val_acc * 100:.2f}% | "
        f"test acc {test_acc * 100:.2f}%",
        flush=True
    )

    summary.append({
        "Model": name,
        "Best_Epoch": None,
        "Val_Accuracy": val_acc,
        "Test_Accuracy": test_acc
    })

    del model
    gc.collect()
    torch.cuda.empty_cache()

for seed in SEEDS:
    print("\n" + "=" * 60)
    print(f"SEED {seed}")
    print("=" * 60)

    set_seed(seed)
    seed_dir = OUTPUT_DIR / f"seed_{seed}"

    generator = torch.Generator().manual_seed(seed)
    train_loader = DataLoader(
        train_items, batch_size=BATCH_SIZE, shuffle=True,
        collate_fn=collate, generator=generator
    )

    model = AutoModelForSequenceClassification.from_pretrained(
        MODEL_NAME,
        num_labels=2,
        id2label={0: "ข่าวปลอม", 1: "ข่าวจริง"},
        label2id=label_mapping
    ).to(device)

    no_decay = ["bias", "LayerNorm.weight"]
    optimizer = torch.optim.AdamW(
        [
            {
                "params": [
                    p for n, p in model.named_parameters()
                    if not any(nd in n for nd in no_decay)
                ],
                "weight_decay": WEIGHT_DECAY
            },
            {
                "params": [
                    p for n, p in model.named_parameters()
                    if any(nd in n for nd in no_decay)
                ],
                "weight_decay": 0.0
            }
        ],
        lr=LEARNING_RATE
    )

    total_steps = len(train_loader) * EPOCHS
    scheduler = get_linear_schedule_with_warmup(
        optimizer,
        num_warmup_steps=int(total_steps * WARMUP_RATIO),
        num_training_steps=total_steps
    )
    scaler = torch.amp.GradScaler("cuda", enabled=use_amp)

    best_val_acc = -1.0
    best_epoch = 0

    for epoch in range(1, EPOCHS + 1):
        model.train()
        start = time.time()
        total_loss = 0.0

        for batch in train_loader:
            batch = {k: v.to(device) for k, v in batch.items()}
            optimizer.zero_grad()

            with torch.autocast(
                device_type=device.type,
                dtype=torch.float16,
                enabled=use_amp
            ):
                loss = model(**batch).loss

            scaler.scale(loss).backward()
            scaler.unscale_(optimizer)
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            scaler.step(optimizer)
            scaler.update()
            scheduler.step()

            total_loss += loss.item()

        val_acc = accuracy_score(
            y_val, predict_proba(model, val_loader).argmax(axis=1)
        )

        print(
            f"Seed {seed} | Epoch {epoch}/{EPOCHS} | "
            f"loss {total_loss / len(train_loader):.4f} | "
            f"val acc {val_acc * 100:.2f}% | "
            f"{time.time() - start:.0f}s",
            flush=True
        )

        if val_acc > best_val_acc:
            best_val_acc = val_acc
            best_epoch = epoch
            model.save_pretrained(seed_dir)
            tokenizer.save_pretrained(seed_dir)

    # โหลด epoch ที่ดีที่สุดของ seed นี้ แล้วเก็บความน่าจะเป็น
    del model, optimizer, scheduler, scaler
    gc.collect()
    torch.cuda.empty_cache()

    model = AutoModelForSequenceClassification.from_pretrained(
        seed_dir
    ).to(device)

    val_probs = predict_proba(model, val_loader)
    test_probs = predict_proba(model, test_loader)

    np.save(seed_dir / "val_probs.npy", val_probs)
    np.save(seed_dir / "test_probs.npy", test_probs)

    val_probs_all.append(val_probs)
    test_probs_all.append(test_probs)

    test_acc = accuracy_score(y_test, test_probs.argmax(axis=1))

    print(
        f"Seed {seed} DONE | best epoch {best_epoch} | "
        f"val acc {best_val_acc * 100:.2f}% | "
        f"test acc {test_acc * 100:.2f}%",
        flush=True
    )

    summary.append({
        "Model": f"WangchanBERTa seed {seed}",
        "Best_Epoch": best_epoch,
        "Val_Accuracy": best_val_acc,
        "Test_Accuracy": test_acc
    })

    del model
    gc.collect()
    torch.cuda.empty_cache()

np.save(OUTPUT_DIR / "y_val.npy", y_val)
np.save(OUTPUT_DIR / "y_test.npy", y_test)

# ==========================================
# 5. ENSEMBLE (AVERAGE PROBABILITIES)
# ==========================================

val_ensemble = np.mean(val_probs_all, axis=0)
test_ensemble = np.mean(test_probs_all, axis=0)

val_acc = accuracy_score(y_val, val_ensemble.argmax(axis=1))
y_pred = test_ensemble.argmax(axis=1)
accuracy = accuracy_score(y_test, y_pred)

print("\n" + "=" * 60)
n_models = len(EXISTING_MODELS) + len(SEEDS)
print(f"ENSEMBLE TEST RESULTS ({n_models} models)")
print("=" * 60)

print("\nEnsemble Val Accuracy (%):", round(val_acc * 100, 2), "%")
print("Ensemble Test Accuracy (%):", round(accuracy * 100, 2), "%")

print("\nClassification Report:")
print(classification_report(
    y_test,
    y_pred,
    labels=[0, 1],
    target_names=target_names,
    digits=4,
    zero_division=0
))

cm = confusion_matrix(y_test, y_pred, labels=[0, 1])
print("Confusion Matrix:")
print(cm)

pd.DataFrame(
    cm,
    index=["Actual_Fake", "Actual_Real"],
    columns=["Predicted_Fake", "Predicted_Real"]
).to_csv(
    REPORT_DIR / "confusion_wangchanberta_ensemble.csv",
    encoding="utf-8-sig"
)

summary.append({
    "Model": f"WangchanBERTa ensemble ({n_models} models)",
    "Best_Epoch": None,
    "Val_Accuracy": val_acc,
    "Test_Accuracy": accuracy
})

pd.DataFrame(summary).to_csv(
    REPORT_DIR / "wangchanberta_ensemble_results.csv",
    index=False,
    encoding="utf-8-sig"
)

print("\nบันทึกผล:", REPORT_DIR / "wangchanberta_ensemble_results.csv")
print("\nWANGCHANBERTA ENSEMBLE COMPLETED")
