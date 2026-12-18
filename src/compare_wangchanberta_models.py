import re
import sys

import numpy as np
import pandas as pd
import torch

from pathlib import Path
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, recall_score
from transformers import AutoTokenizer, AutoModelForSequenceClassification

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from backend.evidence import strip_verdict  # noqa: E402

# ==========================================
# เปรียบเทียบโมเดล WangchanBERTa บน Test set เดียวกัน
#
# ใช้: python src/compare_wangchanberta_models.py [ชื่อ=โฟลเดอร์โมเดล ...]
# ==========================================

MODELS = {
    "v1 (ข้อมูลเดิม)": Path("models/wangchanberta"),
    "v2 (ข้อมูลเดิม + AFNC)": Path("models/wangchanberta_v2")
}
for arg in sys.argv[1:]:
    name, _, path = arg.partition("=")
    MODELS[name] = Path(path)

BASE_PATH = Path("data/processed/clean_dataset.csv")
AFNC_PATH = Path("data/processed/afnc_new.csv")
REPORT_PATH = Path("reports/wangchanberta_model_comparison.csv")

MAX_LENGTH = 128
BATCH_SIZE = 32
NEAR_DUPLICATE_THRESHOLD = 0.8
label_mapping = {"ข่าวปลอม": 0, "ข่าวจริง": 1}

device = torch.device("cuda" if torch.cuda.is_available() else "cpu")


def preprocess_text(text):
    text = str(text).strip().lower()
    text = re.sub(r"\s+", " ", text)
    return text.replace(" ", "<_>")


def normalize(text):
    return re.sub(r"[\s\W_]+", "", str(text)).lower()


def split(path):
    # ต้องแบ่งเหมือน train_wangchanberta*.py ทุกประการ
    # และตัดคำตัดสิน ("ข่าวปลอม อย่าแชร์!") ออกจากหัวข้อเหมือนตอนเทรน
    df = pd.read_csv(path).dropna(subset=["Title", "Verification_Status"])
    df["Title"] = df["Title"].map(strip_verdict)
    df["Label"] = df["Verification_Status"].map(label_mapping).astype(int)
    return train_test_split(
        df, test_size=0.20, random_state=42, stratify=df["Label"]
    )


base_train, base_test = split(BASE_PATH)
_, afnc_test = split(AFNC_PATH)

# ข้อมูลเดิมมีหัวข้อที่เกือบซ้ำกันเอง (ตัดแค่หัวข้อที่ซ้ำทุกตัวอักษร)
# บางหัวข้อใน Test จึงมีหัวข้อเกือบเหมือนกันอยู่ใน Train ด้วย
vectorizer = TfidfVectorizer(analyzer="char", ngram_range=(2, 4)).fit(
    pd.concat([base_train, base_test])["Title"].map(normalize)
)
similarity = (
    vectorizer.transform(base_test["Title"].map(normalize))
    @ vectorizer.transform(base_train["Title"].map(normalize)).T
).max(axis=1).toarray().ravel()
base_test_unique = base_test[similarity < NEAR_DUPLICATE_THRESHOLD]

test_sets = {
    "Test เดิม": base_test,
    "Test เดิม (ไม่รวมหัวข้อที่เกือบซ้ำกับ Train)": base_test_unique,
    "Test ข่าวใหม่ AFNC": afnc_test,
    "Test รวม": pd.concat([base_test, afnc_test]),
    "Test รวม (ไม่รวมหัวข้อที่เกือบซ้ำกับ Train)": pd.concat([base_test_unique, afnc_test])
}


def predict(model, tokenizer, titles):
    preds = []
    texts = [preprocess_text(t) for t in titles]
    with torch.no_grad():
        for i in range(0, len(texts), BATCH_SIZE):
            inputs = tokenizer(
                texts[i:i + BATCH_SIZE], truncation=True,
                max_length=MAX_LENGTH, padding=True, return_tensors="pt"
            ).to(device)
            logits = model(**inputs).logits
            preds.extend(logits.argmax(dim=-1).cpu().tolist())
    return np.array(preds)


rows = []

for model_name, model_dir in MODELS.items():
    tokenizer = AutoTokenizer.from_pretrained(model_dir)
    model = AutoModelForSequenceClassification.from_pretrained(
        model_dir
    ).to(device).eval()

    for set_name, frame in test_sets.items():
        y = frame["Label"].to_numpy()
        p = predict(model, tokenizer, frame["Title"].tolist())
        rows.append({
            "Model": model_name,
            "Test_Set": set_name,
            "Samples": len(frame),
            "Accuracy": accuracy_score(y, p),
            "Fake_Recall": recall_score(y, p, pos_label=0),
            "Real_Recall": recall_score(y, p, pos_label=1),
            "Errors": int((y != p).sum())
        })

    del model
    torch.cuda.empty_cache()

result = pd.DataFrame(rows)
result.to_csv(REPORT_PATH, index=False, encoding="utf-8-sig")

print(result.to_string(
    index=False,
    formatters={
        c: (lambda x: f"{x * 100:.2f}%")
        for c in ["Accuracy", "Fake_Recall", "Real_Recall"]
    }
))
print("\nบันทึกผล:", REPORT_PATH)
