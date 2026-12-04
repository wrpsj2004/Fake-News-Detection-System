
import pandas as pd
from pathlib import Path
from pythainlp.tokenize import word_tokenize

INPUT_PATH = Path("data/processed/clean_dataset.csv")
OUTPUT_PATH = Path("data/processed/tokenized_dataset.csv")

# โหลดข้อมูล
df = pd.read_csv(INPUT_PATH)

# ตรวจสอบข้อมูล
required_columns = ["Title", "Verification_Status"]

if not all(col in df.columns for col in required_columns):
    raise ValueError("ไม่พบคอลัมน์ที่จำเป็น")

# ตัดคำภาษาไทย
def tokenize_thai(text):
    tokens = word_tokenize(
        str(text),
        engine="newmm",
        keep_whitespace=False
    )

    return " ".join(tokens)

print("เริ่มตัดคำภาษาไทย...")

df["Processed_Text"] = df["Title"].apply(tokenize_thai)

# ตรวจสอบตัวอย่าง
print("\nตัวอย่างข้อมูลหลังตัดคำ:")
for i in range(min(5, len(df))):
    print("\nOriginal:", df.iloc[i]["Title"])
    print("Tokenized:", df.iloc[i]["Processed_Text"])

# บันทึกข้อมูล
OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)

df.to_csv(
    OUTPUT_PATH,
    index=False,
    encoding="utf-8-sig"
)

print("\nจำนวนข้อมูล:", len(df))
print("บันทึกไฟล์:", OUTPUT_PATH)
print("PREPROCESSING COMPLETED")
