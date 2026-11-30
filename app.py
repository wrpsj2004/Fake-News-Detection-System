
import re

import streamlit as st
import pandas as pd
import torch

from transformers import (
    AutoTokenizer,
    AutoModelForSequenceClassification
)

from database import (
    init_db,
    save_prediction,
    get_history,
    get_statistics
)

# ==========================================
# 1. PAGE CONFIG
# ==========================================

st.set_page_config(
    page_title="Thai Fake News Detection",
    page_icon="📰",
    layout="wide"
)

# ==========================================
# 2. INITIALIZE DATABASE
# ==========================================

init_db()

# ==========================================
# 3. LOAD MODEL
# ==========================================

# WangchanBERTa v2: fine-tune ด้วยข้อมูลเดิม + ข้อมูลใหม่จาก AFNC
# (src/train_wangchanberta_combined.py)
# Test Accuracy: รวม 91.64% | ข่าวใหม่ AFNC 92.73% | ชุดเดิม 90.24%
MODEL_DIR = "models/wangchanberta_v2"
MAX_LENGTH = 128

DEVICE = torch.device(
    "cuda" if torch.cuda.is_available() else "cpu"
)


@st.cache_resource
def load_model():

    tokenizer = AutoTokenizer.from_pretrained(MODEL_DIR)

    model = AutoModelForSequenceClassification.from_pretrained(
        MODEL_DIR
    ).to(DEVICE)

    model.eval()

    return model, tokenizer


model, tokenizer = load_model()

# ==========================================
# 4. PREPROCESS TEXT
# ==========================================

def preprocess_text(text):

    # ต้องตรงกับตอนเทรน: ตัวพิมพ์เล็ก และแทนช่องว่างด้วย <_>
    text = str(text).strip().lower()
    text = re.sub(r"\s+", " ", text)

    return text.replace(" ", "<_>")


def display_tokens(model_text):

    # แสดงคำที่โมเดลตัดได้ โดยตัดสัญลักษณ์พิเศษ ▁ และ <_> ออก
    tokens = tokenizer.tokenize(model_text)

    words = [
        token.lstrip("▁")
        for token in tokens
        if token not in ("▁", "<_>")
    ]

    return " ".join(word for word in words if word)


# ==========================================
# 5. PREDICTION
# ==========================================

def predict_news(title):

    model_text = preprocess_text(title)

    inputs = tokenizer(
        model_text,
        truncation=True,
        max_length=MAX_LENGTH,
        return_tensors="pt"
    ).to(DEVICE)

    with torch.no_grad():
        logits = model(**inputs).logits

    probabilities = torch.softmax(logits, dim=-1)[0].cpu().tolist()

    # 0 = ข่าวปลอม, 1 = ข่าวจริง
    fake_probability = probabilities[0]
    real_probability = probabilities[1]

    prediction = int(real_probability > fake_probability)

    labels = {
        0: "ข่าวปลอม",
        1: "ข่าวจริง"
    }

    return {
        "processed_text": display_tokens(model_text),
        "result": labels[prediction],
        "confidence": max(probabilities) * 100,
        "fake_probability": fake_probability * 100,
        "real_probability": real_probability * 100
    }


# ==========================================
# 6. WEBSITE HEADER
# ==========================================

st.title("📰 Thai Fake News Detection")

st.caption(
    "ระบบจำแนกหัวข้อข่าวภาษาไทยด้วย WangchanBERTa"
)

st.divider()

# ==========================================
# 7. NAVIGATION TABS
# ==========================================

tab1, tab2 = st.tabs([
    "🔍 วิเคราะห์ข่าว",
    "📋 ประวัติการตรวจสอบ"
])


# ==========================================
# TAB 1: NEWS ANALYSIS
# ==========================================

with tab1:

    st.subheader("ตรวจสอบหัวข้อข่าว")

    news_title = st.text_area(
        "กรอกหัวข้อข่าวที่ต้องการตรวจสอบ",
        placeholder="ตัวอย่าง: รัฐบาลประกาศมาตรการช่วยเหลือประชาชน",
        height=120,
        key="news_input"
    )

    if st.button(
        "🔍 วิเคราะห์ข่าว",
        use_container_width=True,
        type="primary"
    ):

        if not news_title.strip():

            st.warning(
                "กรุณากรอกหัวข้อข่าวก่อนวิเคราะห์"
            )

        else:

            with st.spinner("AI กำลังวิเคราะห์ข่าว..."):

                result = predict_news(
                    news_title.strip()
                )

                # บันทึกลงฐานข้อมูล
                save_prediction(
                    title=news_title.strip(),
                    processed_text=result["processed_text"],
                    prediction=result["result"],
                    confidence=result["confidence"],
                    fake_probability=result["fake_probability"],
                    real_probability=result["real_probability"]
                )

                # เก็บผลไว้แสดงหลัง Streamlit rerun
                st.session_state["last_result"] = result
                st.session_state["last_title"] = news_title.strip()

    # แสดงผลการวิเคราะห์ล่าสุด
    if "last_result" in st.session_state:

        result = st.session_state["last_result"]

        st.divider()

        st.subheader("ผลการวิเคราะห์")

        if result["result"] == "ข่าวจริง":

            st.success("ผลการจำแนก: ข่าวจริง")

        else:

            st.error("ผลการจำแนก: ข่าวปลอม")

        st.metric(
            "ความมั่นใจของโมเดล",
            f'{result["confidence"]:.2f}%'
        )

        st.write("### หัวข้อข่าว")

        st.write(st.session_state["last_title"])

        st.write("### ข้อความหลังตัดคำ")

        st.code(
            result["processed_text"],
            language="text"
        )

        st.write("### ความน่าจะเป็น")

        col1, col2 = st.columns(2)

        with col1:

            st.metric(
                "ข่าวปลอม",
                f'{result["fake_probability"]:.2f}%'
            )

            st.progress(
                result["fake_probability"] / 100
            )

        with col2:

            st.metric(
                "ข่าวจริง",
                f'{result["real_probability"]:.2f}%'
            )

            st.progress(
                result["real_probability"] / 100
            )

        st.info(
            "บันทึกผลการวิเคราะห์ลงฐานข้อมูลแล้ว"
        )

        st.caption(
            "ผลการจำแนกเป็นการประเมินจากรูปแบบหัวข้อข่าว "
            "ไม่ใช่การยืนยันข้อเท็จจริงของข่าว"
        )


# ==========================================
# TAB 2: PREDICTION HISTORY
# ==========================================

with tab2:

    st.subheader("📋 ประวัติการตรวจสอบข่าว")

    total, real_news, fake_news = get_statistics()

    # Summary cards
    col1, col2, col3 = st.columns(3)

    col1.metric(
        "ตรวจสอบทั้งหมด",
        f"{total:,} ข่าว"
    )

    col2.metric(
        "ข่าวจริง",
        f"{real_news:,} ข่าว"
    )

    col3.metric(
        "ข่าวปลอม",
        f"{fake_news:,} ข่าว"
    )

    st.divider()

    history = get_history(limit=100)

    if history:

        df = pd.DataFrame(
            history,
            columns=[
                "ID",
                "หัวข้อข่าว",
                "ผลการจำแนก",
                "ความมั่นใจ (%)",
                "ข่าวปลอม (%)",
                "ข่าวจริง (%)",
                "วันที่ตรวจสอบ"
            ]
        )

        st.dataframe(
            df,
            use_container_width=True,
            hide_index=True
        )

        st.caption(
            "แสดงประวัติ 100 รายการล่าสุด"
        )

    else:

        st.info(
            "ยังไม่มีประวัติการตรวจสอบข่าว"
        )


# ==========================================
# FOOTER
# ==========================================

st.divider()

st.caption(
    "Thai Fake News Detection | WangchanBERTa v2 (Test Accuracy 91.64%)"
)
