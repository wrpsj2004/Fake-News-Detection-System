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
MODEL_DIR = Path("models/wangchanberta")
REPORT_DIR = Path("reports")

MAX_LENGTH = 128
BATCH_SIZE = 16
EPOCHS = 5
LEARNING_RATE = 3e-5
WEIGHT_DECAY = 0.01
WARMUP_RATIO = 0.1
SEED = 42

MODEL_DIR.mkdir(parents=True, exist_ok=True)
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


set_seed(SEED)
device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
use_amp = device.type == "cuda"

print("=" * 60)
print("THAI FAKE NEWS - WANGCHANBERTA FINE-TUNING")
print("=" * 60)
print("Device:", device)
if device.type == "cuda":
    print("GPU:", torch.cuda.get_device_name(0))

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

# ใช้การแบ่งข้อมูลแบบเดียวกับ prepare_features.py
# เพื่อให้เทียบผลกับโมเดล TF-IDF ได้ตรงกัน
train_df, test_df = train_test_split(
    df,
    test_size=0.20,
    random_state=42,
    stratify=df["Label"]
)

# แบ่ง Validation จากชุด Train เพื่อเลือก epoch ที่ดีที่สุด
# (ไม่แตะ Test จนจบการเทรน)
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

    return DataLoader(
        items,
        batch_size=BATCH_SIZE,
        shuffle=shuffle,
        collate_fn=collate
    )


train_loader = make_loader(train_df, shuffle=True)
val_loader = make_loader(val_df, shuffle=False)
test_loader = make_loader(test_df, shuffle=False)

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

    for step, batch in enumerate(train_loader, 1):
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

    val_labels, val_preds = evaluate(val_loader)
    val_acc = accuracy_score(val_labels, val_preds)

    print(
        f"\nEpoch {epoch}/{EPOCHS} | "
        f"loss {total_loss / len(train_loader):.4f} | "
        f"val acc {val_acc * 100:.2f}% | "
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
# 6. EVALUATE BEST MODEL ON TEST SET
# ==========================================

print("\n" + "=" * 60)
print(f"TEST RESULTS (best epoch = {best_epoch})")
print("=" * 60)

model = AutoModelForSequenceClassification.from_pretrained(
    MODEL_DIR
).to(device)

y_test, y_pred = evaluate(test_loader)
accuracy = accuracy_score(y_test, y_pred)

print("\nAccuracy (%):", round(accuracy * 100, 2), "%")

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
    REPORT_DIR / "confusion_wangchanberta.csv",
    encoding="utf-8-sig"
)

report_dict = classification_report(
    y_test,
    y_pred,
    labels=[0, 1],
    target_names=target_names,
    output_dict=True,
    zero_division=0
)

pd.DataFrame([{
    "Model": "WangchanBERTa",
    "Accuracy": accuracy,
    "Precision_Macro": report_dict["macro avg"]["precision"],
    "Recall_Macro": report_dict["macro avg"]["recall"],
    "F1_Macro": report_dict["macro avg"]["f1-score"],
    "F1_Weighted": report_dict["weighted avg"]["f1-score"],
    "Best_Epoch": best_epoch,
    "Val_Accuracy": best_val_acc
}]).to_csv(
    REPORT_DIR / "wangchanberta_results.csv",
    index=False,
    encoding="utf-8-sig"
)

print("\nบันทึกผล:", REPORT_DIR / "wangchanberta_results.csv")
print("\nWANGCHANBERTA TRAINING COMPLETED")
