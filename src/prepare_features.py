
import pandas as pd
import numpy as np
import joblib

from pathlib import Path
from sklearn.model_selection import train_test_split
from sklearn.feature_extraction.text import TfidfVectorizer
from scipy.sparse import save_npz

# ==========================================
# PATHS
# ==========================================

INPUT_PATH = Path("data/processed/tokenized_dataset.csv")
OUTPUT_DIR = Path("data/processed")
MODEL_DIR = Path("models")

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
MODEL_DIR.mkdir(parents=True, exist_ok=True)

# ==========================================
# 1. LOAD DATASET
# ==========================================

print("=" * 60)
print("THAI FAKE NEWS - FEATURE EXTRACTION")
print("=" * 60)

df = pd.read_csv(INPUT_PATH)

print("\nDataset Shape:", df.shape)

# ตรวจสอบคอลัมน์
required_columns = ["Processed_Text", "Verification_Status"]

if not all(col in df.columns for col in required_columns):
    raise ValueError("ไม่พบคอลัมน์ที่จำเป็น")

# ตรวจสอบข้อมูลว่าง
df = df.dropna(subset=required_columns).copy()

# ==========================================
# 2. ENCODE LABELS
# ==========================================

label_mapping = {
    "ข่าวปลอม": 0,
    "ข่าวจริง": 1
}

df["Label"] = df["Verification_Status"].map(label_mapping)

if df["Label"].isna().any():
    raise ValueError("พบ Label ที่ไม่อยู่ใน label_mapping")

X = df["Processed_Text"].astype(str)
y = df["Label"].astype(int)

print("\nLabel Distribution:")
print(df["Verification_Status"].value_counts())

# ==========================================
# 3. TRAIN / TEST SPLIT
# ==========================================

X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.20,
    random_state=42,
    stratify=y
)

print("\nTrain Samples:", len(X_train))
print("Test Samples:", len(X_test))

# ==========================================
# 4. TF-IDF VECTORIZATION
# ==========================================

print("\nกำลังสร้าง TF-IDF...")

vectorizer = TfidfVectorizer(
    tokenizer=str.split,
    token_pattern=None,
    lowercase=False,
    ngram_range=(1, 2),
    min_df=2,
    max_features=30000
)

# Fit เฉพาะชุด Train
X_train_tfidf = vectorizer.fit_transform(X_train)

# Test ใช้ Transform เท่านั้น
X_test_tfidf = vectorizer.transform(X_test)

print("\nTF-IDF Shape:")
print("Train:", X_train_tfidf.shape)
print("Test:", X_test_tfidf.shape)

# ==========================================
# 5. SAVE FILES
# ==========================================

save_npz(
    OUTPUT_DIR / "X_train_tfidf.npz",
    X_train_tfidf
)

save_npz(
    OUTPUT_DIR / "X_test_tfidf.npz",
    X_test_tfidf
)

np.save(OUTPUT_DIR / "y_train.npy", y_train.to_numpy())
np.save(OUTPUT_DIR / "y_test.npy", y_test.to_numpy())

joblib.dump(
    vectorizer,
    MODEL_DIR / "tfidf_vectorizer.joblib"
)

# ==========================================
# 6. SUMMARY
# ==========================================

print("\n" + "=" * 60)
print("FEATURE EXTRACTION SUMMARY")
print("=" * 60)

print("Total Samples:", len(df))
print("Training Samples:", X_train_tfidf.shape[0])
print("Testing Samples:", X_test_tfidf.shape[0])
print("Number of Features:", X_train_tfidf.shape[1])

print("\nSaved Files:")
print("- data/processed/X_train_tfidf.npz")
print("- data/processed/X_test_tfidf.npz")
print("- data/processed/y_train.npy")
print("- data/processed/y_test.npy")
print("- models/tfidf_vectorizer.joblib")

print("\nFEATURE EXTRACTION COMPLETED")
