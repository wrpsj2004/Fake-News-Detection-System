
import pandas as pd
from pathlib import Path

# โหลด Dataset
path = Path("data/raw/dataset.csv")
df = pd.read_csv(path)

print("=" * 60)
print("DEEP DATASET INSPECTION")
print("=" * 60)

# 1. ตรวจสอบขนาดข้อมูล
print("\n[1] Dataset Shape")
print(df.shape)

# 2. ตรวจสอบข้อมูล 10 รายการแรก
print("\n[2] First 10 Rows")
print(df.head(10).to_string(index=False))

# 3. ตรวจสอบคอลัมน์ Index
print("\n[3] Unnamed Column")
if "Unnamed: 0" in df.columns:
    print(df["Unnamed: 0"].head(10).tolist())
    print("Unique values:",
          df["Unnamed: 0"].nunique())
    print("Missing values:",
          df["Unnamed: 0"].isnull().sum())

# 4. ตรวจสอบ Label
print("\n[4] Verification Status")
print(df["Verification_Status"].value_counts(dropna=False))

# 5. ตรวจสอบสัดส่วน Label
print("\n[5] Label Percentage")
print(
    (df["Verification_Status"]
     .value_counts(normalize=True, dropna=False) * 100)
    .round(2)
)

# 6. ตรวจสอบข้อมูลว่าง
print("\n[6] Missing Values")
print(df.isnull().sum())

# 7. ตรวจสอบข่าวซ้ำ
print("\n[7] Duplicate Titles")
print(df["Title"].duplicated().sum())

# 8. ตรวจสอบหัวข้อข่าวที่สั้นหรือว่าง
print("\n[8] Empty or Short Titles")
print("Empty:", df["Title"].fillna("").str.strip().eq("").sum())
print("Shorter than 5 characters:",
      (df["Title"].fillna("").str.strip().str.len() < 5).sum())

# 9. แสดงตัวอย่างข่าวแยกตาม Label
print("\n[9] Sample Titles by Label")

for label in df["Verification_Status"].dropna().unique():
    print(f"\nLabel: {label}")

    sample = df.loc[
        df["Verification_Status"] == label, "Title"
    ].head(5)

    for title in sample:
        print("-", title)

print("\nINSPECTION COMPLETED")
