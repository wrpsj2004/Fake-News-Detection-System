
import pandas as pd
from pathlib import Path

DATA_PATH = Path("data/raw/dataset.csv")

df = pd.read_csv(DATA_PATH)

print("ชื่อคอลัมน์ทั้งหมด:")
print(df.columns.tolist())

# ตรวจสอบการกระจายตัวของข้อมูล
if "Verification_Status" in df.columns:

    print("\nจำนวนข่าวแต่ละประเภท:")
    print(df["Verification_Status"].value_counts(dropna=False))

    print("\nสัดส่วนข่าวแต่ละประเภท:")
    print(
        df["Verification_Status"]
        .value_counts(normalize=True, dropna=False) * 100
    )

else:
    print("ไม่พบคอลัมน์ Verification_Status")
    print("ต้องตรวจสอบชื่อคอลัมน์ก่อนวิเคราะห์")
