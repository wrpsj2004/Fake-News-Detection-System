
import pandas as pd
import re
from pathlib import Path

# =====================================
# 1. กำหนดตำแหน่งไฟล์
# =====================================

INPUT_PATH = Path("data/raw/dataset.csv")
OUTPUT_PATH = Path("data/processed/clean_dataset.csv")
CONFLICT_PATH = Path("data/processed/conflicting_labels.csv")

# =====================================
# 2. โหลด Dataset
# =====================================

df = pd.read_csv(INPUT_PATH)

print("=" * 60)
print("THAI FAKE NEWS - DATA CLEANING")
print("=" * 60)

print("\nข้อมูลก่อนทำความสะอาด:", df.shape)

# =====================================
# 3. เลือกเฉพาะคอลัมน์ที่จำเป็น
# =====================================

df = df[["Title", "Verification_Status"]].copy()

# =====================================
# 4. ทำความสะอาดข้อความ
# =====================================

def normalize_title(text):
    text = str(text).strip()
    text = re.sub(r"\s+", " ", text)
    return text

df["Title"] = df["Title"].apply(normalize_title)
df["Verification_Status"] = (
    df["Verification_Status"].astype(str).str.strip()
)

# ลบข้อมูลที่ไม่มีหัวข้อข่าวหรือ Label
df = df[
    (df["Title"] != "") &
    (df["Verification_Status"] != "")
].copy()

# สร้างข้อความมาตรฐานไว้ตรวจสอบข่าวซ้ำ
df["normalized_title"] = df["Title"]

# =====================================
# 5. ตรวจสอบ Label ที่ขัดแย้งกัน
# =====================================

label_counts = (
    df.groupby("normalized_title")["Verification_Status"]
    .nunique()
)

conflict_titles = label_counts[
    label_counts > 1
].index

conflicts = df[
    df["normalized_title"].isin(conflict_titles)
].copy()

print("\nจำนวนหัวข้อที่มี Label ขัดแย้ง:",
      len(conflict_titles))

# บันทึกข้อมูลที่ขัดแย้งเพื่อให้ตรวจสอบภายหลัง
CONFLICT_PATH.parent.mkdir(
    parents=True, exist_ok=True
)

conflicts.to_csv(
    CONFLICT_PATH,
    index=False,
    encoding="utf-8-sig"
)

# ตัดกลุ่มที่มี Label ขัดแย้งออกจากชุดฝึก
df = df[
    ~df["normalized_title"].isin(conflict_titles)
].copy()

# =====================================
# 6. ลบข่าวซ้ำที่มี Label ตรงกัน
# =====================================

before_dedup = len(df)

df = df.drop_duplicates(
    subset=["normalized_title"],
    keep="first"
).copy()

duplicates_removed = before_dedup - len(df)

# ไม่ต้องใช้คอลัมน์ช่วยอีกต่อไป
df = df[["Title", "Verification_Status"]]

# =====================================
# 7. บันทึก Dataset ใหม่
# =====================================

OUTPUT_PATH.parent.mkdir(
    parents=True, exist_ok=True
)

df.to_csv(
    OUTPUT_PATH,
    index=False,
    encoding="utf-8-sig"
)

# =====================================
# 8. สรุปผล
# =====================================

print("\n" + "=" * 60)
print("CLEANING SUMMARY")
print("=" * 60)

print("จำนวนข้อมูลหลังทำความสะอาด:", len(df))
print("จำนวนข่าวซ้ำที่ลบ:", duplicates_removed)
print("จำนวนหัวข้อที่ Label ขัดแย้ง:", len(conflict_titles))

print("\nจำนวนข่าวแต่ละประเภท:")
print(df["Verification_Status"].value_counts())

print("\nข้อมูลที่บันทึก:", OUTPUT_PATH)
print("ข้อมูล Label ขัดแย้ง:", CONFLICT_PATH)

print("\nCLEANING COMPLETED")
