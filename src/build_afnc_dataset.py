import re
import sys

import pandas as pd

from pathlib import Path
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.neighbors import NearestNeighbors

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from backend.evidence import VERDICT_WORDS, stated_verdict, strip_verdict  # noqa: E402

# ==========================================
# สร้างชุดข้อมูลเพิ่มจากศูนย์ต่อต้านข่าวปลอม (src/fetch_afnc.py)
# เก็บเฉพาะหัวข้อที่ "ใหม่" คือไม่ซ้ำหรือเกือบซ้ำกับข้อมูลเดิม
# (รวมถึง Test set เดิม เพื่อไม่ให้ผลการทดสอบรั่ว)
#
# ประมาณครึ่งหนึ่งของหัวข้อจาก AFNC มีคำตัดสินอยู่ในหัวข้อ เช่น
# "ข่าวปลอม อย่าแชร์! ..." ถ้าเก็บไว้ โมเดลจะเรียนรู้แค่การอ่านคำนี้
# จึงตัดคำตัดสินออกก่อน และตัดหัวข้อที่ยังมีคำตัดสินเหลืออยู่
# ==========================================

BASE_PATH = Path("data/processed/clean_dataset.csv")
AFNC_PATH = Path("data/external/afnc/afnc_posts.csv")
OUTPUT_PATH = Path("data/processed/afnc_new.csv")

# ใช้เฉพาะข่าวจริง/ข่าวปลอม (ข่าวบิดเบือนทำให้ข่าวจริงถูกทายผิดมากขึ้น)
KEEP_LABELS = ["ข่าวปลอม", "ข่าวจริง"]
MIN_LENGTH = 10
NEAR_DUPLICATE_THRESHOLD = 0.8


def normalize(text):
    # ตัดช่องว่างและเครื่องหมายออก เพื่อเทียบหัวข้อที่ต่างกันแค่การเว้นวรรค
    return re.sub(r"[\s\W_]+", "", str(text)).lower()


def is_fake(label):
    return label != "ข่าวจริง"   # ข่าวบิดเบือนนับเป็นข่าวปลอม


print("=" * 60)
print("BUILD AFNC ADDITIONAL DATASET")
print("=" * 60)

base = pd.read_csv(BASE_PATH).dropna(subset=["Title", "Verification_Status"])
base["normalized"] = base["Title"].map(strip_verdict).map(normalize)

afnc = pd.read_csv(AFNC_PATH).dropna(subset=["Title", "Verification_Status"])
print("\nโพสต์จาก AFNC ที่มี Label:", len(afnc))

afnc = afnc[afnc["Verification_Status"].isin(KEEP_LABELS)].copy()
print("เฉพาะข่าวจริง/ข่าวปลอม:", len(afnc))

# คำตัดสินในหัวข้อขัดกับ Label ของโพสต์ -> Label ไม่น่าเชื่อถือ ตัดทิ้ง
stated = afnc["Title"].map(stated_verdict)
contradicts = stated.notna() & (
    stated.map(is_fake) != afnc["Verification_Status"].map(is_fake)
)
afnc = afnc[~contradicts]
print("คำตัดสินในหัวข้อขัดกับ Label:", int(contradicts.sum()))

afnc["Title"] = afnc["Title"].map(strip_verdict)
print("หัวข้อที่มีคำตัดสิน (ตัดคำนั้นออกแล้ว):", int(stated.notna().sum() - contradicts.sum()))

# ยังมีคำตัดสินเหลือ เช่น "5 วิธีจับไต๋ข่าวปลอม" ไม่ใช่ข้ออ้างที่ต้องตรวจสอบ
still_labelled = afnc["Title"].str.contains(VERDICT_WORDS)
afnc = afnc[~still_labelled]
print("ยังมีคำตัดสินเหลืออยู่:", int(still_labelled.sum()))

afnc["normalized"] = afnc["Title"].map(normalize)
afnc = afnc[afnc["normalized"].str.len() >= MIN_LENGTH]

# หัวข้อเดียวกันแต่ Label ขัดแย้งกัน -> ตัดทิ้ง
conflict = afnc.groupby("normalized")["Verification_Status"].nunique()
afnc = afnc[~afnc["normalized"].isin(conflict[conflict > 1].index)]
afnc = afnc.drop_duplicates("normalized")
print("หลังตัดหัวข้อสั้นและหัวข้อซ้ำ:", len(afnc))

# cosine similarity ของ char n-gram
vectorizer = TfidfVectorizer(analyzer="char", ngram_range=(2, 4)).fit(
    pd.concat([base["normalized"], afnc["normalized"]])
)

# ตัดหัวข้อที่เกือบซ้ำกับข้อมูลเดิม
nn = NearestNeighbors(n_neighbors=1, metric="cosine").fit(
    vectorizer.transform(base["normalized"])
)
distance, _ = nn.kneighbors(vectorizer.transform(afnc["normalized"]))
afnc["Max_Similarity_To_Base"] = 1 - distance[:, 0]

new = afnc[afnc["Max_Similarity_To_Base"] < NEAR_DUPLICATE_THRESHOLD].copy()
print("ซ้ำหรือเกือบซ้ำกับข้อมูลเดิม:", len(afnc) - len(new))

# ตัดหัวข้อที่เกือบซ้ำกันเองใน AFNC (เก็บโพสต์ล่าสุด)
# ไม่งั้นหัวข้อเกือบเหมือนกันอาจไปอยู่ทั้งใน Train และ Test
new = new.sort_values("Date", ascending=False).reset_index(drop=True)
vectors = vectorizer.transform(new["normalized"])
neighbors = NearestNeighbors(
    radius=1 - NEAR_DUPLICATE_THRESHOLD, metric="cosine"
).fit(vectors).radius_neighbors(vectors, return_distance=False)

kept = set()
for i, near in enumerate(neighbors):
    if not any(j in kept for j in near if j != i):
        kept.add(i)

print("เกือบซ้ำกันเองใน AFNC:", len(new) - len(kept))
new = new.loc[sorted(kept)]
print("หัวข้อใหม่:", len(new))

new = new.sort_values("Date").reset_index(drop=True)
new[["Post_ID", "Date", "Title", "Verification_Status", "Link"]].to_csv(
    OUTPUT_PATH, index=False, encoding="utf-8-sig"
)

print("\nLabel Distribution:")
print(new["Verification_Status"].value_counts())
print("\nบันทึกไฟล์:", OUTPUT_PATH)
print("BUILD COMPLETED")
