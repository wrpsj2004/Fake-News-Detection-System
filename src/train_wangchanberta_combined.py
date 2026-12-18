import random
import re
import sys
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

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from backend.evidence import strip_verdict  # noqa: E402

# ==========================================
# 1. CONFIG
# ==========================================

MODEL_NAME = "airesearch/wangchanberta-base-att-spm-uncased"

BASE_PATH = Path("data/processed/clean_dataset.csv")
AFNC_PATH = Path("data/processed/afnc_new.csv")   # src/build_afnc_dataset.py
MODEL_DIR = Path("models/wangchanberta_v2")
REPORT_DIR = Path("reports")

MAX_LENGTH = 128
BATCH_SIZE = 16
EPOCHS = 3
LEARNING_RATE = 3e-5
WEIGHT_DECAY = 0.01
WARMUP_RATIO = 0.1
SEED = 42

MODEL_DIR.mkdir(parents=True, exist_ok=True)
REPORT_DIR.mkdir(parents=True, exist_ok=True)

# 0 = ข่าวปลอม, 1 = ข่าวจริง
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


def load_and_split(path):
    df = pd.read_csv(path)
    df = df.dropna(subset=["Title", "Verification_Status"]).copy()
    # ตัดคำตัดสินในหัวข้อ เช่น "ข่าวปลอม อย่าแชร์!" ไม่ให้โมเดลอ่านคำตอบจากหัวข้อ
    # (afnc_new.csv ตัดไว้แล้ว ข้อมูลเดิมมีราว 50 หัวข้อ) ไม่ตัดแถวทิ้ง
    # เพื่อให้การแบ่ง Train/Test เหมือนเดิมทุกประการ
    df["Title"] = df["Title"].map(strip_verdict)
    df["Label"] = df["Verification_Status"].map(label_mapping)

    if df["Label"].isna().any():
        raise ValueError(f"พบ Label ที่ไม่อยู่ใน label_mapping: {path}")

    df["Label"] = df["Label"].astype(int)
    df["Text"] = df["Title"].apply(preprocess_text)

    # แบ่งแบบเดียวกับ train_wangchanberta.py: Test 20%, Validation 10% ของ Train
    train, test = train_test_split(
        df, test_size=0.20, random_state=42, stratify=df["Label"]
    )
    train, val = train_test_split(
        train, test_size=0.10, random_state=42, stratify=train["Label"]
    )
    return train, val, test


set_seed(SEED)
device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
use_amp = device.type == "cuda"

print("=" * 60)
print("THAI FAKE NEWS - WANGCHANBERTA (CURRENT + AFNC DATA)")
print("=" * 60)
print("Device:", device)

# ==========================================
# 2. LOAD DATA
# ==========================================

# ข้อมูลเดิม: แบ่งเหมือนเดิมทุกประการ เพื่อให้เทียบกับ v1 บน Test set เดิมได้
base_train, base_val, base_test = load_and_split(BASE_PATH)

# ข้อมูลใหม่จาก AFNC (ตัดหัวข้อที่ซ้ำหรือเกือบซ้ำกับข้อมูลเดิมแล้ว)
afnc_train, afnc_val, afnc_test = load_and_split(AFNC_PATH)

train_df = pd.concat([base_train, afnc_train])
val_df = pd.concat([base_val, afnc_val])

test_sets = {
    "Test เดิม": base_test,
    "Test ข่าวใหม่ AFNC": afnc_test,
    "Test รวม": pd.concat([base_test, afnc_test])
}

print(f"\nTrain: {len(train_df)} (เดิม {len(base_train)} + AFNC {len(afnc_train)})")
print(f"Validation: {len(val_df)} (เดิม {len(base_val)} + AFNC {len(afnc_val)})")
for name, frame in test_sets.items():
    print(f"{name}: {len(frame)}")
print("Train Label Distribution:", train_df["Label"].value_counts().to_dict())

# ==========================================
# 3. TOKENIZER AND DATALOADERS
# ==========================================

tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME)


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


def make_loader(frame, shuffle):
    encodings = tokenizer(
        frame["Text"].tolist(),
        truncation=True,
        max_length=MAX_LENGTH
    )
    items = [
        {
            "input_ids": encodings["input_ids"][i],
            "attention_mask": encodings["attention_mask"][i],
            "labels": int(label)
        }
        for i, label in enumerate(frame["Label"].tolist())
    ]
    return DataLoader(
        items, batch_size=BATCH_SIZE, shuffle=shuffle, collate_fn=collate
    )


train_loader = make_loader(train_df, shuffle=True)
val_loaders = {
    "เดิม": make_loader(base_val, shuffle=False),
    "AFNC": make_loader(afnc_val, shuffle=False)
}

# ==========================================
# 4. MODEL AND OPTIMIZER
# ==========================================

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


def evaluate(loader):
    model.eval()
    all_preds, all_labels = [], []
    with torch.no_grad():
        for batch in loader:
            batch = {k: v.to(device) for k, v in batch.items()}
            with torch.autocast(
                device_type=device.type,
                dtype=torch.float16,
                enabled=use_amp
            ):
                logits = model(**batch).logits
            all_preds.extend(logits.argmax(dim=-1).cpu().tolist())
            all_labels.extend(batch["labels"].cpu().tolist())
    return np.array(all_labels), np.array(all_preds)


# ==========================================
# 5. TRAIN
# ==========================================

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

    # เลือก epoch จากค่าเฉลี่ยของ Validation เดิมและ AFNC
    # เพื่อไม่ให้ข้อมูล AFNC ที่มีมากกว่ากลบผลของข้อมูลเดิม
    val_accs = {
        name: accuracy_score(*evaluate(loader))
        for name, loader in val_loaders.items()
    }
    val_acc = float(np.mean(list(val_accs.values())))

    print(
        f"\nEpoch {epoch}/{EPOCHS} | "
        f"loss {total_loss / len(train_loader):.4f} | "
        f"val เดิม {val_accs['เดิม'] * 100:.2f}% | "
        f"val AFNC {val_accs['AFNC'] * 100:.2f}% | "
        f"เฉลี่ย {val_acc * 100:.2f}% | "
        f"{time.time() - start:.0f}s",
        flush=True
    )

    if val_acc > best_val_acc:
        best_val_acc = val_acc
        best_epoch = epoch
        model.save_pretrained(MODEL_DIR)
        tokenizer.save_pretrained(MODEL_DIR)
        print("  บันทึกโมเดลที่ดีที่สุด:", MODEL_DIR)

# ==========================================
# 6. EVALUATE BEST MODEL ON EACH TEST SET
# ==========================================

print("\n" + "=" * 60)
print(f"TEST RESULTS (best epoch = {best_epoch})")
print("=" * 60)

model = AutoModelForSequenceClassification.from_pretrained(
    MODEL_DIR
).to(device)

results = []

for name, frame in test_sets.items():
    y_test, y_pred = evaluate(make_loader(frame, shuffle=False))
    accuracy = accuracy_score(y_test, y_pred)

    report = classification_report(
        y_test, y_pred, labels=[0, 1], target_names=target_names,
        output_dict=True, zero_division=0
    )
    cm = confusion_matrix(y_test, y_pred, labels=[0, 1])

    print(f"\n[{name}] n={len(frame)} | Accuracy (%): {accuracy * 100:.2f} %")
    print(classification_report(
        y_test, y_pred, labels=[0, 1], target_names=target_names,
        digits=4, zero_division=0
    ))
    print("Confusion Matrix:")
    print(cm)

    results.append({
        "Test_Set": name,
        "Samples": len(frame),
        "Accuracy": accuracy,
        "Fake_Recall": report["ข่าวปลอม"]["recall"],
        "Real_Recall": report["ข่าวจริง"]["recall"],
        "F1_Macro": report["macro avg"]["f1-score"],
        "TN_Fake_as_Fake": cm[0, 0],
        "FP_Fake_as_Real": cm[0, 1],
        "FN_Real_as_Fake": cm[1, 0],
        "TP_Real_as_Real": cm[1, 1],
        "Best_Epoch": best_epoch
    })

pd.DataFrame(results).to_csv(
    REPORT_DIR / "wangchanberta_v2_results.csv",
    index=False,
    encoding="utf-8-sig"
)

print("\nบันทึกผล:", REPORT_DIR / "wangchanberta_v2_results.csv")
print("\nWANGCHANBERTA V2 TRAINING COMPLETED")
