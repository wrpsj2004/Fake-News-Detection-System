
from pythainlp.tokenize import word_tokenize

# ตัวอย่างข้อความภาษาไทย
texts = [
    "รัฐบาลแจกเงินช่วยเหลือประชาชน",
    "กรมการจัดหางานเปิดรับสมัครงาน",
    "ข่าวปลอมเกี่ยวกับการลงทุนออนไลน์"
]

print("=" * 50)
print("THAI WORD TOKENIZATION TEST")
print("=" * 50)

for text in texts:

    tokens = word_tokenize(
        text,
        engine="newmm",
        keep_whitespace=False
    )

    print("\nข้อความต้นฉบับ:")
    print(text)

    print("ผลการตัดคำ:")
    print(tokens)

    print("ข้อความหลังตัดคำ:")
    print(" ".join(tokens))

print("\nTOKENIZATION COMPLETED")
