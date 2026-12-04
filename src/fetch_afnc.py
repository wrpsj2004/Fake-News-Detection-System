import html
import json
import re
import time

import pandas as pd
import requests

from pathlib import Path

# ==========================================
# ดึงหัวข้อข่าวที่ตรวจสอบแล้วจากศูนย์ต่อต้านข่าวปลอม
# (antifakenewscenter.com) ผ่าน WordPress REST API สาธารณะ
# robots.txt อนุญาต (Disallow เฉพาะ /wp-admin/ และ /wp-includes/)
# ==========================================

API_URL = "https://www.antifakenewscenter.com/wp-json/wp/v2/posts"
OUTPUT_DIR = Path("data/external/afnc")
RAW_DIR = OUTPUT_DIR / "raw"
OUTPUT_PATH = OUTPUT_DIR / "afnc_posts.csv"

# Tag ID ของผลการตรวจสอบบนเว็บไซต์
LABEL_TAGS = {
    11: "ข่าวปลอม",
    35: "ข่าวจริง",
    374: "ข่าวบิดเบือน"
}

PER_PAGE = 100
DELAY_SECONDS = 2.0
HEADERS = {"User-Agent": "Mozilla/5.0 (research data collection)"}

RAW_DIR.mkdir(parents=True, exist_ok=True)


def fetch_page(page):
    params = {
        "per_page": PER_PAGE,
        "page": page,
        "tags": ",".join(str(t) for t in LABEL_TAGS),
        "orderby": "date",
        "order": "desc",
        "_fields": "id,date,link,title,tags,categories"
    }

    for attempt in range(5):
        response = requests.get(
            API_URL, params=params, headers=HEADERS, timeout=60
        )

        if response.status_code == 200:
            return response

        if response.status_code in (429, 500, 502, 503, 504):
            wait = DELAY_SECONDS * (2 ** (attempt + 1))
            print(f"  HTTP {response.status_code} รอ {wait:.0f}s แล้วลองใหม่")
            time.sleep(wait)
            continue

        response.raise_for_status()

    raise RuntimeError(f"ดึงหน้า {page} ไม่สำเร็จ")


def clean_title(raw_title):
    text = html.unescape(raw_title)
    text = re.sub(r"<[^>]+>", "", text)
    return re.sub(r"\s+", " ", text).strip()


print("=" * 60)
print("FETCH ANTI-FAKE NEWS CENTER POSTS")
print("=" * 60)

first = fetch_page(1)
total = int(first.headers.get("X-WP-Total", 0))
total_pages = int(first.headers.get("X-WP-TotalPages", 1))
print(f"\nพบโพสต์ที่มีผลการตรวจสอบ: {total:,} รายการ ({total_pages} หน้า)")

posts = []

for page in range(1, total_pages + 1):
    raw_path = RAW_DIR / f"page_{page:04d}.json"

    # ข้ามหน้าที่ดึงไว้แล้ว (รันซ้ำได้หากหยุดกลางคัน)
    if raw_path.exists():
        data = json.loads(raw_path.read_text(encoding="utf-8"))
    else:
        response = first if page == 1 else fetch_page(page)
        data = response.json()
        raw_path.write_text(
            json.dumps(data, ensure_ascii=False), encoding="utf-8"
        )
        time.sleep(DELAY_SECONDS)

    posts.extend(data)

    if page % 10 == 0 or page == total_pages:
        print(f"  หน้า {page}/{total_pages} | รวม {len(posts):,} โพสต์", flush=True)

# ==========================================
# แปลงเป็นตาราง
# ==========================================

rows = []

for post in posts:
    labels = [
        LABEL_TAGS[t] for t in post.get("tags", []) if t in LABEL_TAGS
    ]

    rows.append({
        "Post_ID": post["id"],
        "Date": post["date"],
        "Title": clean_title(post["title"]["rendered"]),
        "Verification_Status": labels[0] if len(labels) == 1 else None,
        "All_Label_Tags": "|".join(labels),
        "Link": post["link"]
    })

df = pd.DataFrame(rows).drop_duplicates("Post_ID")

ambiguous = df["Verification_Status"].isna().sum()

df.to_csv(OUTPUT_PATH, index=False, encoding="utf-8-sig")

print("\nจำนวนโพสต์:", len(df))
print("มีหลาย Label (ตัดสินไม่ได้):", ambiguous)
print("\nLabel Distribution:")
print(df["Verification_Status"].value_counts())
print("\nช่วงวันที่:", df["Date"].min()[:10], "ถึง", df["Date"].max()[:10])
print("\nบันทึกไฟล์:", OUTPUT_PATH)
print("FETCH COMPLETED")
