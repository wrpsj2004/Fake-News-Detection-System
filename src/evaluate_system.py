"""Measure the whole system (AFNC evidence + WangchanBERTa v2), not just the model.

The web app answers with AFNC's verdict when it finds a fact-check with
similarity >= STRONG_SIMILARITY (evidence.py), and with the model otherwise.
This script measures:

1. System accuracy at several evidence thresholds, with the model deciding
   "fake" when P(fake) >= 0.5 (what the app does today).
2. The model's decision threshold: P(fake) >= t. t is chosen on the
   validation set only, then reported once on the test set.

Leakage: AFNC test headlines are themselves in the AFNC index, so for every
headline we hide from the index
  - its own post (same link) and any post with the same normalised title;
  - in "strict" mode, also every post published on or after its own date,
    so only fact-checks that already existed can count as evidence.
The original dataset has no links or dates; for it we hide posts with the
same normalised title (its likely source post). Its evidence numbers are
therefore less certain than the AFNC ones.

Run from the project root:  python src/evaluate_system.py
Writes reports/system_evaluation.csv and reports/threshold_tuning.csv.
"""

import sys
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from sklearn.metrics import accuracy_score, f1_score, recall_score
from sklearn.model_selection import train_test_split
from transformers import AutoModelForSequenceClassification, AutoTokenizer

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from backend.evidence import load_index, normalize, strip_verdict  # noqa: E402
from backend.predictor import MAX_LENGTH, MODEL_DIR, preprocess_text  # noqa: E402

BASE_PATH = Path("data/processed/clean_dataset.csv")
AFNC_PATH = Path("data/processed/afnc_new.csv")
SYSTEM_REPORT = Path("reports/system_evaluation.csv")
THRESHOLD_REPORT = Path("reports/threshold_tuning.csv")

EVIDENCE_THRESHOLDS = [None, 0.4, 0.5, 0.6]   # None = model only
DECISION_THRESHOLDS = np.round(np.arange(0.30, 0.951, 0.01), 2)
# The app shows "ยังไม่แน่ชัด" when the answer comes from the model with
# confidence below LOW_CONFIDENCE (predictor.py), i.e. 0.30 < P(fake) < 0.70
UNSURE_MARGIN = 0.20
BATCH_SIZE = 64
label_mapping = {"ข่าวปลอม": 0, "ข่าวจริง": 1}   # 0 = fake, 1 = real (as in training)


# ==========================================
# 1. DATA: the same splits as src/train_wangchanberta_combined.py
# ==========================================

def load_and_split(path, source):
    df = pd.read_csv(path).dropna(subset=["Title", "Verification_Status"]).copy()
    df["Title"] = df["Title"].map(strip_verdict)
    df["Label"] = df["Verification_Status"].map(label_mapping).astype(int)
    df["Source"] = source
    train, test = train_test_split(df, test_size=0.20, random_state=42, stratify=df["Label"])
    train, val = train_test_split(train, test_size=0.10, random_state=42, stratify=train["Label"])
    return val, test


base_val, base_test = load_and_split(BASE_PATH, "base")
afnc_val, afnc_test = load_and_split(AFNC_PATH, "afnc")
splits = {
    "val": pd.concat([base_val, afnc_val], ignore_index=True),
    "test": pd.concat([base_test, afnc_test], ignore_index=True),
}


# ==========================================
# 2. MODEL: P(fake) for every headline
# ==========================================

device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
tokenizer = AutoTokenizer.from_pretrained(MODEL_DIR)
model = AutoModelForSequenceClassification.from_pretrained(MODEL_DIR).to(device).eval()


def fake_probability(titles):
    out = []
    texts = [preprocess_text(t) for t in titles]
    with torch.no_grad():
        for i in range(0, len(texts), BATCH_SIZE):
            inputs = tokenizer(
                texts[i:i + BATCH_SIZE], truncation=True, max_length=MAX_LENGTH,
                padding=True, return_tensors="pt",
            ).to(device)
            probs = torch.softmax(model(**inputs).logits.float(), dim=-1)
            out.extend(probs[:, 0].cpu().tolist())
    return np.array(out)


for frame in splits.values():
    frame["p_fake"] = fake_probability(frame["Title"].tolist())


# ==========================================
# 3. EVIDENCE: best AFNC match, with the headline's own post hidden
# ==========================================

index = load_index()
if index is None:
    sys.exit("ไม่พบข้อมูล AFNC (data/external/afnc/afnc_posts.csv หรือ data/processed/afnc_new.csv)")
idx = index["frame"]
idx_link = idx["Link"].to_numpy()
idx_norm = idx["normalized"].to_numpy()
idx_date = pd.to_datetime(idx["Date"], errors="coerce").to_numpy()
idx_fake = (idx["Verification_Status"] != "ข่าวจริง").to_numpy()   # บิดเบือนนับเป็นข่าวปลอม (เหมือน conflicts_with)


def best_matches(frame, strict):
    """Similarity and AFNC verdict (True = fake) of the best allowed match."""
    queries = frame["Title"].map(normalize)
    scores = index["vectorizer"].transform(queries) @ index["matrix"].T
    best_sim = np.zeros(len(frame))
    best_fake = np.zeros(len(frame), dtype=bool)
    for row, (norm, source, link, date) in enumerate(zip(
        queries, frame["Source"], frame.get("Link", pd.Series([None] * len(frame))),
        pd.to_datetime(frame.get("Date", pd.Series([None] * len(frame))), errors="coerce"),
    )):
        sims = scores.getrow(row).toarray().ravel()
        hidden = idx_norm == norm
        if source == "afnc":
            hidden |= idx_link == link
            if strict and pd.notna(date):
                hidden |= ~(idx_date < np.datetime64(date))   # NaT ก็ถูกซ่อน
        sims[hidden] = 0.0
        best = int(sims.argmax())
        best_sim[row], best_fake[row] = sims[best], idx_fake[best]
    return best_sim, best_fake


for frame in splits.values():
    for mode in ("own_post", "strict"):
        frame[f"sim_{mode}"], frame[f"afnc_fake_{mode}"] = best_matches(frame, mode == "strict")


# ==========================================
# 4. METRICS
# ==========================================

def predict(frame, decision, evidence, mode):
    """1 = real, 0 = fake, like the labels."""
    pred = np.where(frame["p_fake"] >= decision, 0, 1)
    used = np.zeros(len(frame), dtype=bool)
    if evidence is not None:
        used = frame[f"sim_{mode}"].to_numpy() >= evidence
        pred = np.where(used, np.where(frame[f"afnc_fake_{mode}"], 0, 1), pred)
    return pred, used


def metrics(y, pred, used, p_fake):
    # สิ่งที่ผู้ใช้เห็นจริง: ผลจาก AFNC หรือผลจากโมเดลที่มั่นใจพอ ส่วนที่เหลือแสดง "ยังไม่แน่ชัด"
    decided = used | (np.abs(p_fake - 0.5) >= UNSURE_MARGIN)
    return {
        "Samples": len(y),
        "Accuracy": accuracy_score(y, pred),
        "Fake_Recall": recall_score(y, pred, pos_label=0),
        "Real_Recall": recall_score(y, pred, pos_label=1),
        "F1_Macro": f1_score(y, pred, average="macro"),
        "AFNC_Coverage": used.mean(),
        "AFNC_Accuracy": accuracy_score(y[used], pred[used]) if used.any() else np.nan,
        "Shown_Unsure": 1 - decided.mean(),
        "Accuracy_When_Decided": accuracy_score(y[decided], pred[decided]),
    }


def subsets(frame):
    return {
        "รวม": frame,
        "ข่าวใหม่ AFNC": frame[frame["Source"] == "afnc"],
        "ข้อมูลเดิม": frame[frame["Source"] == "base"],
    }


# --- 4a. Decision threshold, chosen on validation (model only) ---
val = splits["val"]
y_val = val["Label"].to_numpy()
tuning = []
for t in DECISION_THRESHOLDS:
    pred, used = predict(val, t, None, None)
    tuning.append({"Threshold": t, **metrics(y_val, pred, used, val["p_fake"].to_numpy())})
tuning = pd.DataFrame(tuning).drop(
    columns=["AFNC_Coverage", "AFNC_Accuracy", "Shown_Unsure", "Accuracy_When_Decided"]
)
best_t = float(tuning.loc[tuning["F1_Macro"].idxmax(), "Threshold"])
tuning.to_csv(THRESHOLD_REPORT, index=False, encoding="utf-8-sig")

# --- 4b. Everything on test, reported once ---
rows = []
for decision in (0.5, best_t):
    for evidence in EVIDENCE_THRESHOLDS:
        for mode in (("-",) if evidence is None else ("own_post", "strict")):
            for set_name, frame in subsets(splits["test"]).items():
                y = frame["Label"].to_numpy()
                pred, used = predict(frame, decision, evidence, mode)
                rows.append({
                    "Decision_Threshold": decision,
                    "Evidence_Threshold": "model only" if evidence is None else evidence,
                    "Hidden_From_Index": mode,
                    "Test_Set": set_name,
                    **metrics(y, pred, used, frame["p_fake"].to_numpy()),
                })
result = pd.DataFrame(rows)
result.to_csv(SYSTEM_REPORT, index=False, encoding="utf-8-sig")

# ==========================================
# 5. PRINT
# ==========================================

pct = {c: (lambda x: "-" if pd.isna(x) else f"{x * 100:.2f}%")
       for c in ["Accuracy", "Fake_Recall", "Real_Recall", "F1_Macro", "AFNC_Coverage", "AFNC_Accuracy",
                 "Shown_Unsure", "Accuracy_When_Decided"]}
print(f"Device: {device} · index: {index['source']} ({len(idx):,} posts)")
print(f"Validation {len(val)} · Test {len(splits['test'])}")
print("\nDECISION THRESHOLD (validation, model only) — top 5 by F1 macro")
print(tuning.sort_values("F1_Macro", ascending=False).head(5).to_string(index=False, formatters=pct))
print(f"\nChosen on validation: P(fake) >= {best_t:.2f}")
print("\nTEST RESULTS")
print(result.to_string(index=False, formatters=pct))
print(f"\nSaved {SYSTEM_REPORT} and {THRESHOLD_REPORT}")
