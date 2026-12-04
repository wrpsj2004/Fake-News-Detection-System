
import sqlite3
from pathlib import Path
from datetime import datetime

# ตำแหน่งฐานข้อมูล
DB_PATH = Path("database/fake_news.db")


# ==========================================
# 1. CONNECT DATABASE
# ==========================================

def get_connection():

    DB_PATH.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    conn = sqlite3.connect(DB_PATH)

    return conn


# ==========================================
# 2. CREATE TABLE
# ==========================================

def init_db():

    conn = get_connection()

    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS prediction_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            processed_text TEXT NOT NULL,
            prediction TEXT NOT NULL,
            confidence REAL NOT NULL,
            fake_probability REAL NOT NULL,
            real_probability REAL NOT NULL,
            created_at TEXT NOT NULL
        )
    """)

    conn.commit()
    conn.close()


# ==========================================
# 3. INSERT PREDICTION
# ==========================================

def save_prediction(
    title,
    processed_text,
    prediction,
    confidence,
    fake_probability,
    real_probability
):

    conn = get_connection()

    cursor = conn.cursor()

    created_at = datetime.now().strftime(
        "%Y-%m-%d %H:%M:%S"
    )

    cursor.execute("""
        INSERT INTO prediction_history (
            title,
            processed_text,
            prediction,
            confidence,
            fake_probability,
            real_probability,
            created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
    """, (
        title,
        processed_text,
        prediction,
        confidence,
        fake_probability,
        real_probability,
        created_at
    ))

    conn.commit()
    conn.close()


# ==========================================
# 4. GET HISTORY
# ==========================================

def get_history(limit=100):

    conn = get_connection()

    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            id,
            title,
            prediction,
            confidence,
            fake_probability,
            real_probability,
            created_at
        FROM prediction_history
        ORDER BY id DESC
        LIMIT ?
    """, (limit,))

    rows = cursor.fetchall()

    conn.close()

    return rows


# ==========================================
# 5. GET STATISTICS
# ==========================================

def get_statistics():

    conn = get_connection()

    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            COUNT(*),
            SUM(CASE WHEN prediction = 'ข่าวจริง' THEN 1 ELSE 0 END),
            SUM(CASE WHEN prediction = 'ข่าวปลอม' THEN 1 ELSE 0 END)
        FROM prediction_history
    """)

    result = cursor.fetchone()

    conn.close()

    total = result[0] or 0
    real_news = result[1] or 0
    fake_news = result[2] or 0

    return total, real_news, fake_news
