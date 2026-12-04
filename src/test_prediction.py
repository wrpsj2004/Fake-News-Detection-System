
import joblib

from pathlib import Path
from pythainlp.tokenize import word_tokenize

# โหลดโมเดลและ TF-IDF
model = joblib.load(
    "models/logistic_regression.joblib"
)

vectorizer = joblib.load(
    "models/tfidf_vectorizer.joblib"
)

# แปลงหัวข้อข่าวเป็นข้อความที่ผ่านการตัดคำ
def preprocess_text(text):
    tokens = word_tokenize(
        text,
        engine="newmm",
        keep_whitespace=False
    )
    return " ".join(tokens)

# ทำนายหัวข้อข่าว
def predict_news(title):

    processed_text = preprocess_text(title)

    # แปลงข้อความเป็น TF-IDF
    features = vectorizer.transform([processed_text])

    # ทำนายประเภทข่าว
    prediction = model.predict(features)[0]

    # คำนวณความน่าจะเป็น
    probabilities = model.predict_proba(features)[0]

    # จับคู่ Probability กับ Label
    probability_map = dict(
        zip(model.classes_, probabilities)
    )

    labels = {
        0: "ข่าวปลอม",
        1: "ข่าวจริง"
    }

    result = labels[int(prediction)]
    confidence = probability_map[int(prediction)] * 100

    print("\n" + "=" * 50)
    print("THAI FAKE NEWS DETECTION")
    print("=" * 50)

    print("หัวข้อข่าว:", title)
    print("ข้อความหลังตัดคำ:", processed_text)
    print("ผลการจำแนก:", result)
    print("ความมั่นใจของโมเดล:", f"{confidence:.2f}%")

    print("\nความน่าจะเป็น:")
    print(
        "ข่าวปลอม:",
        f"{probability_map[0] * 100:.2f}%"
    )
    print(
        "ข่าวจริง:",
        f"{probability_map[1] * 100:.2f}%"
    )

    print("=" * 50)

# ทดสอบข่าวตัวอย่าง
test_titles = [
    "รัฐบาลประกาศมาตรการช่วยเหลือประชาชน",
    "ธนาคารแจกเงินให้ประชาชนทุกคนผ่านลิงก์ออนไลน์",
    "กรมทางหลวงรายงานความคืบหน้าการก่อสร้างถนน"
]

for title in test_titles:
    predict_news(title)
