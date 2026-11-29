
import pandas as pd
from pathlib import Path

# กำหนดตำแหน่ง Dataset
DATA_PATH = Path("data/raw/dataset.csv")

# ตรวจสอบว่ามีไฟล์หรือไม่
if not DATA_PATH.exists():
    print("ไม่พบไฟล์ Dataset!")
    print("กรุณาตรวจสอบตำแหน่ง data/raw/dataset.csv")
    raise SystemExit

# อ่านไฟล์ CSV
df = pd.read_csv(DATA_PATH)

# แสดงข้อมูลเบื้องต้น
print("=" * 50)
print("THAI FAKE NEWS DATASET")
print("=" * 50)

print("\nจำนวนแถวและคอลัมน์:")
print(df.shape)

print("\nชื่อคอลัมน์:")
print(df.columns.tolist())

print("\nตัวอย่างข้อมูล 5 รายการ:")
print(df.head().to_string())

print("\nข้อมูลที่หายไป:")
print(df.isnull().sum())

print("\nจำนวนข้อมูลซ้ำ:")
print(df.duplicated().sum())

print("\nประเภทข้อมูล:")
print(df.dtypes)
