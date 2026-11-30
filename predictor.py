"""WangchanBERTa v2 inference shared by the Streamlit app and the FastAPI backend."""

import re
from functools import lru_cache

import torch
from transformers import AutoTokenizer, AutoModelForSequenceClassification

# WangchanBERTa v2: fine-tune ด้วยข้อมูลเดิม + ข้อมูลใหม่จาก AFNC
# (src/train_wangchanberta_combined.py)
# Test Accuracy: รวม 91.64% | ข่าวใหม่ AFNC 92.73% | ชุดเดิม 90.24%
MODEL_DIR = "models/wangchanberta_v2"
MODEL_NAME = "WangchanBERTa v2"
MODEL_ACCURACY = 91.64
MAX_LENGTH = 128
MAX_INPUT_CHARS = 300

# ต่ำกว่าระดับนี้ถือว่าโมเดล "ไม่แน่ใจ"
LOW_CONFIDENCE = 70
HIGH_CONFIDENCE = 90

LABELS = {0: "ข่าวปลอม", 1: "ข่าวจริง"}

DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")


@lru_cache(maxsize=1)
def load_model():
    tokenizer = AutoTokenizer.from_pretrained(MODEL_DIR)
    model = AutoModelForSequenceClassification.from_pretrained(MODEL_DIR).to(DEVICE)
    model.eval()
    return model, tokenizer


def preprocess_text(text):
    # ต้องตรงกับตอนเทรน: ตัวพิมพ์เล็ก และแทนช่องว่างด้วย <_>
    text = str(text).strip().lower()
    text = re.sub(r"\s+", " ", text)
    return text.replace(" ", "<_>")


def display_tokens(model_text):
    # แสดงคำที่โมเดลตัดได้ โดยตัดสัญลักษณ์พิเศษ ▁ และ <_> ออก
    _, tokenizer = load_model()
    words = [
        token.lstrip("▁")
        for token in tokenizer.tokenize(model_text)
        if token not in ("▁", "<_>")
    ]
    return " ".join(word for word in words if word)


def confidence_level(confidence):
    """Return "high", "medium" or "low" for a confidence in percent."""
    if confidence >= HIGH_CONFIDENCE:
        return "high"
    if confidence >= LOW_CONFIDENCE:
        return "medium"
    return "low"


def predict_news(title):
    model, tokenizer = load_model()
    model_text = preprocess_text(title)

    inputs = tokenizer(
        model_text,
        truncation=True,
        max_length=MAX_LENGTH,
        return_tensors="pt"
    ).to(DEVICE)

    with torch.no_grad():
        logits = model(**inputs).logits

    # 0 = ข่าวปลอม, 1 = ข่าวจริง
    fake_probability, real_probability = (
        torch.softmax(logits, dim=-1)[0].cpu().tolist()
    )
    prediction = int(real_probability > fake_probability)
    confidence = max(fake_probability, real_probability) * 100

    return {
        "processed_text": display_tokens(model_text),
        "result": LABELS[prediction],
        "confidence": confidence,
        "confidence_level": confidence_level(confidence),
        "fake_probability": fake_probability * 100,
        "real_probability": real_probability * 100
    }
