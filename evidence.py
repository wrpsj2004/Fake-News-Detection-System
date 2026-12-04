"""Find headlines the Anti-Fake News Center (AFNC) has already fact-checked.

Similarity is cosine similarity of character 2-4-gram TF-IDF vectors, the same
representation src/build_afnc_dataset.py uses to detect near-duplicates.

Thresholds were measured on the 1,438 held-out AFNC test headlines, with each
headline's own post excluded from the index and verdict labels removed from
both sides. With the full AFNC index, when the closest fact-check has
similarity >= 0.4 its verdict matched the true label 96.7% of the time
(shown for 33% of headlines), >= 0.5 98.4% and >= 0.6 100%. At >= 0.3 it was
only 92.8%, so weaker matches are not shown.
"""

import re
from functools import lru_cache
from pathlib import Path

import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer

# ใช้ไฟล์เต็มจาก src/fetch_afnc.py ถ้ามี (มีข่าวบิดเบือนและข่าวที่ซ้ำกับชุดเดิมด้วย)
# ถ้าไม่มี ใช้ afnc_new.csv ที่อยู่ใน repository
EVIDENCE_SOURCES = [
    Path("data/external/afnc/afnc_posts.csv"),
    Path("data/processed/afnc_new.csv"),
]

VERDICTS = ("ข่าวปลอม", "ข่าวจริง", "ข่าวบิดเบือน")

MIN_SIMILARITY = 0.4       # แสดงเป็นหลักฐาน
STRONG_SIMILARITY = 0.5    # ถ้าขัดกับผลของโมเดล ให้แจ้งเตือน
VERY_SIMILAR = 0.6
MAX_RESULTS = 3


_VERDICT = r"(?:ข่าวปลอม|ข่าวจริง|ข่าวบิดเบือน)"
_DONT_SHARE = r"(?:อย่าแชร์|อย่าเชื่อ|อย่าหลงเชื่อ|หยุดแชร์|ไม่ควรแชร์(?:ต่อ)?)"
_LEADING_VERDICT = re.compile(
    rf"^\s*{_VERDICT}\s*[!！.]*\s*{_DONT_SHARE}?\s*[!！.]*\s*"
)
# เช่น "... ข่าวปลอม สร้างความปั่นป่วน ระวัง!! อย่าแชร์" หรือ "... ข่าวปลอม!" ท้ายหัวข้อ
_TRAILING_VERDICT = re.compile(
    rf"\s*[-–…]*\s*{_VERDICT}\s*[!！.]*(?:.{{0,60}}?{_DONT_SHARE})?\s*[!！.]*\s*$"
)
# หัวข้อที่ยังมีคำตัดสินหลังตัดแล้ว (เช่น "... ยันข่าวปลอม") ใช้เทรนไม่ได้
VERDICT_WORDS = re.compile(rf"{_VERDICT}|{_DONT_SHARE}")


def strip_verdict(title):
    """Remove AFNC's verdict label, e.g. "ข่าวปลอม อย่าแชร์! ..." -> "...".

    About half of AFNC's post titles start with the verdict. Comparing without
    it matches headlines on their content, not on the label.
    """
    title = _LEADING_VERDICT.sub("", str(title))
    return _TRAILING_VERDICT.sub("", title).strip()


def stated_verdict(title):
    """The verdict written in the title itself ("ข่าวปลอม", ...) or None."""
    title = str(title)
    match = _LEADING_VERDICT.match(title) or _TRAILING_VERDICT.search(title)
    found = re.search(_VERDICT, match.group(0)) if match else None
    return found.group(0) if found else None


def normalize(text):
    # ตัดคำตัดสิน ช่องว่าง และเครื่องหมายออก
    return re.sub(r"[\s\W_]+", "", strip_verdict(text)).lower()


@lru_cache(maxsize=1)
def load_index():
    path = next((p for p in EVIDENCE_SOURCES if p.exists()), None)
    if path is None:
        return None

    df = pd.read_csv(path).dropna(subset=["Title", "Verification_Status", "Link"])
    df = df[df["Verification_Status"].isin(VERDICTS)].copy()
    df["normalized"] = df["Title"].map(normalize)
    df = df[df["normalized"].str.len() > 0]
    # โพสต์ที่หัวข้อเหมือนกัน เก็บอันล่าสุด
    df = df.sort_values("Date").drop_duplicates("normalized", keep="last")
    df = df.reset_index(drop=True)

    vectorizer = TfidfVectorizer(
        analyzer="char", ngram_range=(2, 4), sublinear_tf=True
    )
    matrix = vectorizer.fit_transform(df["normalized"])
    return {"source": str(path), "frame": df, "vectorizer": vectorizer, "matrix": matrix}


def index_size():
    index = load_index()
    return 0 if index is None else len(index["frame"])


def find_similar(title, limit=MAX_RESULTS, min_similarity=MIN_SIMILARITY):
    index = load_index()
    query = normalize(title)
    if index is None or not query:
        return []

    scores = (index["vectorizer"].transform([query]) @ index["matrix"].T).toarray()[0]
    best = scores.argsort()[::-1][:limit]

    results = []
    for i in best:
        if scores[i] < min_similarity:
            break
        row = index["frame"].iloc[i]
        results.append({
            # ป้ายผลแสดงแยกอยู่แล้ว จึงตัดคำตัดสินออกจากหัวข้อ
            "title": strip_verdict(row["Title"]) or row["Title"],
            "verdict": row["Verification_Status"],
            "date": str(row["Date"])[:10] if pd.notna(row["Date"]) else None,
            "link": row["Link"],
            "similarity": round(float(scores[i]), 4),
        })
    return results


def conflicts_with(prediction, matches):
    """True when a strong match's AFNC verdict disagrees with the model."""
    if not matches or matches[0]["similarity"] < STRONG_SIMILARITY:
        return False
    afnc_is_fake = matches[0]["verdict"] != "ข่าวจริง"   # บิดเบือนนับเป็นข่าวปลอม
    return afnc_is_fake != (prediction == "ข่าวปลอม")
