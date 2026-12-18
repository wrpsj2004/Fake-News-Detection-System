import sys
from pathlib import Path

# Add the project root to the import path so database.py can be found
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.database import get_history, get_statistics

# ตรวจสอบจำนวนข้อมูล
total, real_news, fake_news = get_statistics()

print("=" * 50)
print("DATABASE INSPECTION")
print("=" * 50)

print("จำนวนการตรวจสอบทั้งหมด:", total)
print("ข่าวจริง:", real_news)
print("ข่าวปลอม:", fake_news)

print("\nประวัติ 5 รายการล่าสุด:")

history = get_history(limit=5)

for row in history:
    print("\nID:", row[0])
    print("หัวข้อข่าว:", row[1])
    print("ผลการจำแนก:", row[2])
    print("ความมั่นใจ:", round(row[3], 2), "%")
    print("วันที่ตรวจสอบ:", row[6])

print("\nDATABASE CHECK COMPLETED")
