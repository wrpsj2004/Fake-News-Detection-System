"""WangchanBERTa v2 inference shared by the Streamlit app and the FastAPI backend."""

import re
import zlib
from functools import lru_cache

import numpy as np
import torch
from transformers import AutoTokenizer, AutoModelForSequenceClassification

# WangchanBERTa v2: fine-tune ด้วยข้อมูลเดิม + ข้อมูลใหม่จาก AFNC
# (src/train_wangchanberta_combined.py)
# Test Accuracy: รวม 90.10% | ข่าวใหม่ AFNC 89.15% | ชุดเดิม 91.29%
# (หัวข้อในข้อมูลเทรนและทดสอบตัดคำตัดสิน เช่น "ข่าวปลอม อย่าแชร์!" ออกแล้ว)
MODEL_DIR = "models/wangchanberta_v2"
MODEL_NAME = "WangchanBERTa v2"
MODEL_ACCURACY = 90.10
MAX_LENGTH = 128
MAX_INPUT_CHARS = 300

# การอธิบายว่าคำไหนมีผล (Kernel SHAP)
MAX_EXPLAIN_WORDS = 60       # หัวข้อข่าวทั่วไปมี 10-30 คำ
SHAP_SAMPLES = 160           # จำนวนรูปแบบการตัดคำที่สุ่ม
EXPLAIN_BATCH_SIZE = 64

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


def _fake_margins(texts):
    """Logit(fake) - logit(real) for each raw headline, in one batch."""
    model, tokenizer = load_model()
    inputs = tokenizer(
        [preprocess_text(t) for t in texts],
        truncation=True,
        max_length=MAX_LENGTH,
        padding=True,
        return_tensors="pt"
    ).to(DEVICE)
    with torch.no_grad():
        logits = model(**inputs).logits.float()
    return (logits[:, 0] - logits[:, 1]).cpu().tolist()


def _join_words(words, keep):
    """Rebuild the headline from the kept word positions (whitespace kept)."""
    text = "".join(w for i, w in enumerate(words) if i in keep or not w.strip())
    return re.sub(r"\s+", " ", text).strip()


def _shap_coalitions(n_words, rng):
    """Word on/off patterns and regression weights for Kernel SHAP.

    Short headlines enumerate every pattern with the exact Shapley kernel
    weights; longer ones sample patterns from the kernel distribution, which
    makes equal regression weights correct.
    """
    from math import comb

    sizes = np.arange(1, n_words)
    if 2 ** n_words - 2 <= SHAP_SAMPLES:
        rows = [
            [(code >> k) & 1 for k in range(n_words)]
            for code in range(1, 2 ** n_words - 1)
        ]
        weights = [
            (n_words - 1) / (comb(n_words, sum(r)) * sum(r) * (n_words - sum(r)))
            for r in rows
        ]
        return np.array(rows, dtype=float), np.array(weights)

    p = (n_words - 1) / (sizes * (n_words - sizes))
    p = p / p.sum()
    rows = np.zeros((SHAP_SAMPLES, n_words))
    for row, size in zip(rows, rng.choice(sizes, size=SHAP_SAMPLES, p=p)):
        row[rng.choice(n_words, size=size, replace=False)] = 1
    return rows, np.ones(SHAP_SAMPLES)


def explain_news(title, max_words=MAX_EXPLAIN_WORDS):
    """Word importance with Kernel SHAP over Thai words.

    The headline is split into words with PyThaiNLP (newmm). The model scores
    many versions of the headline with different words removed, and a weighted
    linear fit estimates each word's contribution to the fake-vs-real log-odds
    (log-odds do not saturate near 0% and 100% like probabilities do). In a
    deletion test on 200 test headlines this was more faithful than removing
    one word at a time (log-odds drop 3.41 vs 2.99 after deleting the top 3
    words; 0.45 for random words).

    Returns [{"text": word, "weight": w}]: the words join back into the
    headline, w > 0 pushes towards fake and w < 0 towards real, scaled so the
    most influential word has |w| = 1, and w is None for whitespace and for
    words past max_words.
    """
    from pythainlp.tokenize import word_tokenize

    text = re.sub(r"\s+", " ", str(title).strip())
    words = word_tokenize(text, engine="newmm", keep_whitespace=True)
    scored = [i for i, w in enumerate(words) if w.strip()][:max_words]
    fixed = set(i for i, w in enumerate(words) if w.strip()) - set(scored)

    contributions = {}
    if len(scored) == 1:
        full, empty = _fake_margins([text, ""])
        contributions[scored[0]] = full - empty
    elif scored:
        # seed จากข้อความ เพื่อให้หัวข้อเดิมได้คำอธิบายเดิมทุกครั้ง
        rng = np.random.default_rng(zlib.crc32(text.encode("utf-8")))
        rows, weights = _shap_coalitions(len(scored), rng)
        rows = np.vstack([np.ones(len(scored)), np.zeros(len(scored)), rows])
        weights = np.concatenate([[1e4, 1e4], weights])  # บังคับให้ผลรวมตรงกับผลจริง

        texts = [
            _join_words(words, fixed | {scored[k] for k in np.flatnonzero(row)})
            for row in rows
        ]
        margins = np.array([
            m
            for i in range(0, len(texts), EXPLAIN_BATCH_SIZE)
            for m in _fake_margins(texts[i:i + EXPLAIN_BATCH_SIZE])
        ])

        design = np.hstack([np.ones((len(rows), 1)), rows]) * np.sqrt(weights)[:, None]
        phi = np.linalg.lstsq(design, margins * np.sqrt(weights), rcond=None)[0][1:]
        contributions = dict(zip(scored, phi.tolist()))

    scale = max((abs(v) for v in contributions.values()), default=0.0) or 1.0

    return [
        {
            "text": word,
            "weight": round(contributions[i] / scale, 4) if i in contributions else None
        }
        for i, word in enumerate(words)
    ]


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
