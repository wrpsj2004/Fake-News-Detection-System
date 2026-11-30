import re

import pandas as pd

from pathlib import Path
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.neighbors import NearestNeighbors

# ==========================================
# สร้างชุดข้อมูลเพิ่มจากศูนย์ต่อต้านข่าวปลอม (src/fetch_afnc.py)
# เก็บเฉพาะหัวข้อที่ "ใหม่" คือไม่ซ้ำหรือเกือบซ้ำกับข้อมูลเดิม
# (รวมถึง Test set เดิม เพื่อไม่ให้ผลการทดสอบรั่ว)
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


print("=" * 60)
print("BUILD AFNC ADDITIONAL DATASET")
print("=" * 60)

base = pd.read_csv(BASE_PATH).dropna(subset=["Title", "Verification_Status"])
base["normalized"] = base["Title"].map(normalize)

afnc = pd.read_csv(AFNC_PATH).dropna(subset=["Title", "Verification_Status"])
print("\nโพสต์จาก AFNC ที่มี Label:", len(afnc))

afnc = afnc[afnc["Verification_Status"].isin(KEEP_LABELS)].copy()
afnc["normalized"] = afnc["Title"].map(normalize)
afnc = afnc[afnc["normalized"].str.len() >= MIN_LENGTH]

# หัวข้อเดียวกันแต่ Label ขัดแย้งกัน -> ตัดทิ้ง
conflict = afnc.groupby("normalized")["Verification_Status"].nunique()
afnc = afnc[~afnc["normalized"].isin(conflict[conflict > 1].index)]
afnc = afnc.drop_duplicates("normalized")
print("หลังตัดข่าวบิดเบือน หัวข้อสั้น และหัวข้อซ้ำ:", len(afnc))

# ตัดหัวข้อที่เกือบซ้ำกับข้อมูลเดิม (cosine similarity ของ char n-gram)
vectorizer = TfidfVectorizer(analyzer="char", ngram_range=(2, 4)).fit(
    pd.concat([base["normalized"], afnc["normalized"]])
)
nn = NearestNeighbors(n_neighbors=1, metric="cosine").fit(
    vectorizer.transform(base["normalized"])
)
distance, _ = nn.kneighbors(vectorizer.transform(afnc["normalized"]))
afnc["Max_Similarity_To_Base"] = 1 - distance[:, 0]

new = afnc[afnc["Max_Similarity_To_Base"] < NEAR_DUPLICATE_THRESHOLD].copy()
print("ซ้ำหรือเกือบซ้ำกับข้อมูลเดิม:", len(afnc) - len(new))
print("หัวข้อใหม่:", len(new))

new = new.sort_values("Date").reset_index(drop=True)
new[["Post_ID", "Date", "Title", "Verification_Status", "Link"]].to_csv(
    OUTPUT_PATH, index=False, encoding="utf-8-sig"
)

print("\nLabel Distribution:")
print(new["Verification_Status"].value_counts())
print("\nบันทึกไฟล์:", OUTPUT_PATH)
print("BUILD COMPLETED")
