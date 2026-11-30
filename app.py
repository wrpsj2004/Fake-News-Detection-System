
import html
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
    page_title="ตรวจข่าวปลอม | Thai Fake News Detection",
    page_icon="📰",
    layout="centered"
)

# ==========================================
# 2. STYLE
# ==========================================

st.markdown(
    """
    <style>
    @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;500;600;700&display=swap');

    html, body, p, li, label, textarea, input, button,
    h1, h2, h3, h4, h5, h6, .stMarkdown, .stCaption {
        font-family: 'Noto Sans Thai', 'Source Sans Pro', sans-serif;
    }

    .block-container { padding-top: 2rem; padding-bottom: 3rem; }

    .app-header { margin-bottom: 0.5rem; }
    .app-header h1 { font-size: 2rem; font-weight: 700; margin: 0; }
    .app-header p { opacity: 0.75; margin: 0.25rem 0 0 0; }

    .verdict {
        border-radius: 16px;
        padding: 1.25rem 1.5rem;
        margin: 0.5rem 0 1rem 0;
        border: 1px solid;
    }
    .verdict.fake   { background: rgba(220, 38, 38, 0.08);  border-color: rgba(220, 38, 38, 0.45); }
    .verdict.real   { background: rgba(22, 163, 74, 0.08);  border-color: rgba(22, 163, 74, 0.45); }
    .verdict.unsure { background: rgba(217, 119, 6, 0.08);  border-color: rgba(217, 119, 6, 0.45); }

    .verdict .label { font-size: 0.9rem; opacity: 0.75; margin-bottom: 0.15rem; }
    .verdict .result { font-size: 1.9rem; font-weight: 700; line-height: 1.3; }
    .verdict.fake .result   { color: #dc2626; }
    .verdict.real .result   { color: #16a34a; }
    .verdict.unsure .result { color: #d97706; }
    .verdict .level { font-size: 1rem; margin-top: 0.25rem; }
    .verdict .title {
        margin-top: 0.85rem; padding-top: 0.85rem;
        border-top: 1px dashed rgba(128, 128, 128, 0.35);
        font-size: 0.95rem; opacity: 0.85;
    }

    .prob-labels {
        display: flex; justify-content: space-between;
        font-size: 0.9rem; margin-bottom: 0.35rem;
    }
    .prob-bar {
        display: flex; height: 14px; border-radius: 999px;
        overflow: hidden; background: rgba(128, 128, 128, 0.2);
    }
    .prob-bar .fake { background: #dc2626; }
    .prob-bar .real { background: #16a34a; }

    .step {
        border: 1px solid rgba(128, 128, 128, 0.25);
        border-radius: 12px; padding: 0.9rem 1rem; height: 100%;
    }
    .step .num { font-weight: 700; color: #2563eb; }
    </style>
    """,
    unsafe_allow_html=True
)

# ==========================================
# 3. INITIALIZE DATABASE
# ==========================================

init_db()

# ==========================================
# 4. LOAD MODEL
# ==========================================

# WangchanBERTa v2: fine-tune ด้วยข้อมูลเดิม + ข้อมูลใหม่จาก AFNC
# (src/train_wangchanberta_combined.py)
# Test Accuracy: รวม 91.64% | ข่าวใหม่ AFNC 92.73% | ชุดเดิม 90.24%
MODEL_DIR = "models/wangchanberta_v2"
MODEL_ACCURACY = 91.64
MAX_LENGTH = 128
MAX_INPUT_CHARS = 300

# ต่ำกว่าระดับนี้ถือว่าโมเดล "ไม่แน่ใจ"
LOW_CONFIDENCE = 70
HIGH_CONFIDENCE = 90

DEVICE = torch.device(
    "cuda" if torch.cuda.is_available() else "cpu"
)

EXAMPLE_HEADLINES = [
    "ธนาคารแจกเงินให้ประชาชนทุกคนผ่านลิงก์ออนไลน์",
    "กรมทางหลวงรายงานความคืบหน้าการก่อสร้างถนน",
    "ดื่มน้ำมะนาวผสมโซดา ช่วยรักษาโรคมะเร็งได้",
    "ธ.ก.ส. เปิดเพจให้บริการสินเชื่อส่วนบุคคล ไม่ต้องใช้หลักทรัพย์ค้ำประกัน"
]


@st.cache_resource(show_spinner="กำลังโหลดโมเดล AI...")
def load_model():

    tokenizer = AutoTokenizer.from_pretrained(MODEL_DIR)

    model = AutoModelForSequenceClassification.from_pretrained(
        MODEL_DIR
    ).to(DEVICE)

    model.eval()

    return model, tokenizer


model, tokenizer = load_model()

# ==========================================
# 5. PREPROCESS TEXT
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
# 6. PREDICTION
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
# 7. UI HELPERS
# ==========================================

def use_example():

    choice = st.session_state.get("example_choice")

    if choice:
        st.session_state["news_input"] = choice
        st.session_state.pop("last_result", None)

    # รีเซ็ตตัวเลือก เพื่อให้กดตัวอย่างเดิมซ้ำได้
    st.session_state["example_choice"] = None


def clear_input():

    st.session_state["news_input"] = ""
    st.session_state.pop("last_result", None)
    st.session_state.pop("last_title", None)


def confidence_level(confidence):

    if confidence >= HIGH_CONFIDENCE:
        return "ความมั่นใจสูง"

    if confidence >= LOW_CONFIDENCE:
        return "ความมั่นใจปานกลาง"

    return "ความมั่นใจต่ำ"


def render_verdict(result, title):

    confidence = result["confidence"]
    is_fake = result["result"] == "ข่าวปลอม"

    if confidence < LOW_CONFIDENCE:
        css_class = "unsure"
        icon = "⚠️"
        headline = f"ไม่แน่ใจ (โน้มไปทาง{result['result']})"
    elif is_fake:
        css_class = "fake"
        icon = "🚫"
        headline = "มีแนวโน้มเป็นข่าวปลอม"
    else:
        css_class = "real"
        icon = "✅"
        headline = "มีแนวโน้มเป็นข่าวจริง"

    st.markdown(
        f"""
        <div class="verdict {css_class}">
            <div class="label">ผลการวิเคราะห์</div>
            <div class="result">{icon} {headline}</div>
            <div class="level">{confidence_level(confidence)} · {confidence:.1f}%</div>
            <div class="title">“{html.escape(title)}”</div>
        </div>
        """,
        unsafe_allow_html=True
    )

    fake = result["fake_probability"]
    real = result["real_probability"]

    st.markdown(
        f"""
        <div class="prob-labels">
            <span>🚫 ข่าวปลอม <b>{fake:.1f}%</b></span>
            <span>ข่าวจริง <b>{real:.1f}%</b> ✅</span>
        </div>
        <div class="prob-bar">
            <div class="fake" style="width:{fake:.2f}%"></div>
            <div class="real" style="width:{real:.2f}%"></div>
        </div>
        """,
        unsafe_allow_html=True
    )


def render_advice(result):

    st.write("")

    if result["confidence"] < LOW_CONFIDENCE:
        st.warning(
            "โมเดลยังตัดสินไม่ได้ชัดเจน "
            "ควรตรวจสอบกับแหล่งข่าวทางการก่อนเชื่อหรือแชร์",
            icon="⚠️"
        )
    elif result["result"] == "ข่าวปลอม":
        st.error(
            "**อย่าเพิ่งแชร์** และอย่ากดลิงก์หรือให้ข้อมูลส่วนตัว "
            "ตรวจสอบกับหน่วยงานที่ถูกอ้างถึงโดยตรง",
            icon="🛑"
        )
    else:
        st.success(
            "หัวข้อมีลักษณะคล้ายข่าวจริง "
            "แต่ควรตรวจสอบจากแหล่งข่าวทางการอีกครั้งก่อนแชร์",
            icon="👍"
        )

    st.caption(
        "ตรวจสอบเพิ่มเติมได้ที่ "
        "[ศูนย์ต่อต้านข่าวปลอม (AFNC)](https://www.antifakenewscenter.com/)"
    )


# ==========================================
# 8. HEADER
# ==========================================

st.markdown(
    """
    <div class="app-header">
        <h1>📰 ตรวจข่าวปลอม</h1>
        <p>วางหัวข้อข่าวภาษาไทย แล้วให้ AI ช่วยประเมินว่ามีแนวโน้มเป็นข่าวจริงหรือข่าวปลอม</p>
    </div>
    """,
    unsafe_allow_html=True
)

st.badge(
    f"WangchanBERTa · ความแม่นยำ {MODEL_ACCURACY:.2f}%",
    icon=":material/verified:",
    color="blue"
)

tab_check, tab_history, tab_about = st.tabs([
    "🔍 ตรวจสอบข่าว",
    "📋 ประวัติ",
    "ℹ️ เกี่ยวกับระบบ"
])

# ==========================================
# TAB 1: CHECK NEWS
# ==========================================

with tab_check:

    with st.container(border=True):

        news_title = st.text_area(
            "หัวข้อข่าว",
            placeholder="เช่น ธนาคารแจกเงินให้ประชาชนทุกคนผ่านลิงก์ออนไลน์",
            height=110,
            max_chars=MAX_INPUT_CHARS,
            key="news_input"
        )

        st.pills(
            "หรือลองตัวอย่าง",
            EXAMPLE_HEADLINES,
            selection_mode="single",
            key="example_choice",
            on_change=use_example
        )

        col_analyze, col_clear = st.columns([3, 1])

        analyze = col_analyze.button(
            "วิเคราะห์ข่าว",
            icon=":material/search:",
            type="primary",
            width="stretch"
        )

        col_clear.button(
            "ล้าง",
            icon=":material/close:",
            on_click=clear_input,
            width="stretch"
        )

    if analyze:

        title = news_title.strip()

        if not title:

            st.warning("กรุณากรอกหัวข้อข่าวก่อนวิเคราะห์", icon="✏️")

        else:

            with st.spinner("AI กำลังวิเคราะห์ข่าว..."):

                result = predict_news(title)

                # บันทึกลงฐานข้อมูล
                save_prediction(
                    title=title,
                    processed_text=result["processed_text"],
                    prediction=result["result"],
                    confidence=result["confidence"],
                    fake_probability=result["fake_probability"],
                    real_probability=result["real_probability"]
                )

            # เก็บผลไว้แสดงหลัง Streamlit rerun
            st.session_state["last_result"] = result
            st.session_state["last_title"] = title

    # แสดงผลการวิเคราะห์ล่าสุด
    if "last_result" in st.session_state:

        result = st.session_state["last_result"]

        render_verdict(result, st.session_state["last_title"])
        render_advice(result)

        with st.expander("รายละเอียดทางเทคนิค"):

            st.write("**คำที่โมเดลอ่านได้หลังตัดคำ**")
            st.code(result["processed_text"], language="text")

            st.write(
                f"ความน่าจะเป็น: ข่าวปลอม {result['fake_probability']:.2f}% · "
                f"ข่าวจริง {result['real_probability']:.2f}%"
            )
            st.caption("บันทึกผลลงประวัติแล้ว")

    st.caption(
        "ผลลัพธ์เป็นการประเมินจากรูปแบบของหัวข้อข่าว "
        "ไม่ใช่การยืนยันข้อเท็จจริง"
    )

# ==========================================
# TAB 2: HISTORY
# ==========================================

with tab_history:

    total, real_news, fake_news = get_statistics()

    col1, col2, col3 = st.columns(3)

    col1.metric("ตรวจสอบทั้งหมด", f"{total:,}", border=True)
    col2.metric("ข่าวจริง", f"{real_news:,}", border=True)
    col3.metric("ข่าวปลอม", f"{fake_news:,}", border=True)

    history = get_history(limit=100)

    if not history:

        st.info(
            "ยังไม่มีประวัติ ลองตรวจสอบข่าวแรกที่แท็บ “ตรวจสอบข่าว”",
            icon="📭"
        )

    else:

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

        df["วันที่ตรวจสอบ"] = pd.to_datetime(df["วันที่ตรวจสอบ"])

        col_search, col_filter = st.columns([3, 2])

        search = col_search.text_input(
            "ค้นหาหัวข้อข่าว",
            placeholder="พิมพ์คำที่ต้องการค้นหา",
            label_visibility="collapsed"
        )

        result_filter = col_filter.segmented_control(
            "กรองผล",
            ["ทั้งหมด", "ข่าวจริง", "ข่าวปลอม"],
            default="ทั้งหมด",
            label_visibility="collapsed"
        )

        view = df

        if search.strip():
            view = view[
                view["หัวข้อข่าว"].str.contains(
                    search.strip(), case=False, regex=False
                )
            ]

        if result_filter in ("ข่าวจริง", "ข่าวปลอม"):
            view = view[view["ผลการจำแนก"] == result_filter]

        st.dataframe(
            view[[
                "วันที่ตรวจสอบ",
                "หัวข้อข่าว",
                "ผลการจำแนก",
                "ความมั่นใจ (%)"
            ]],
            hide_index=True,
            width="stretch",
            column_config={
                "วันที่ตรวจสอบ": st.column_config.DatetimeColumn(
                    format="D MMM YYYY, HH:mm"
                ),
                "หัวข้อข่าว": st.column_config.TextColumn(width="large"),
                "ความมั่นใจ (%)": st.column_config.ProgressColumn(
                    min_value=0, max_value=100, format="%.1f%%"
                )
            }
        )

        col_caption, col_download = st.columns([3, 2])

        col_caption.caption(
            f"แสดง {len(view):,} จาก {len(df):,} รายการล่าสุด"
        )

        col_download.download_button(
            "ดาวน์โหลด CSV",
            data=df.to_csv(index=False).encode("utf-8-sig"),
            file_name="fake_news_history.csv",
            mime="text/csv",
            icon=":material/download:",
            width="stretch"
        )

# ==========================================
# TAB 3: ABOUT
# ==========================================

with tab_about:

    st.subheader("ระบบนี้ทำงานอย่างไร")

    steps = [
        ("1", "รับหัวข้อข่าว", "ผู้ใช้วางหัวข้อข่าวภาษาไทยที่ต้องการตรวจสอบ"),
        ("2", "ตัดคำและวิเคราะห์", "WangchanBERTa อ่านความหมายของประโยคทั้งหัวข้อ"),
        ("3", "ประเมินผล", "แสดงความน่าจะเป็นว่าเป็นข่าวจริงหรือข่าวปลอม")
    ]

    for column, (num, name, desc) in zip(st.columns(3), steps):
        column.markdown(
            f'<div class="step"><div class="num">ขั้นที่ {num}</div>'
            f"<b>{name}</b><br><small>{desc}</small></div>",
            unsafe_allow_html=True
        )

    st.subheader("ความแม่นยำของโมเดล")

    st.dataframe(
        pd.DataFrame({
            "ชุดทดสอบ": [
                "ข่าวใหม่จาก AFNC (2563–2569)",
                "ชุดข้อมูลเดิม",
                "รวมทั้งหมด"
            ],
            "จำนวนข่าว": [1459, 1148, 2607],
            "Accuracy (%)": [92.73, 90.24, 91.64]
        }),
        hide_index=True,
        width="stretch",
        column_config={
            "Accuracy (%)": st.column_config.ProgressColumn(
                min_value=0, max_value=100, format="%.2f%%"
            )
        }
    )

    st.caption(
        "ทดสอบกับหัวข้อข่าวที่โมเดลไม่เคยเห็นระหว่างการเทรน "
        "เทียบกับ TF-IDF + Logistic Regression ที่ได้ 88.07% บนชุดข้อมูลเดิม"
    )

    st.subheader("ข้อมูลที่ใช้")

    st.markdown(
        "- หัวข้อข่าวที่ผ่านการตรวจสอบข้อเท็จจริงแล้วจาก "
        "[ศูนย์ต่อต้านข่าวปลอม](https://www.antifakenewscenter.com/) "
        "รวมประมาณ 13,000 หัวข้อ\n"
        "- ตัดหัวข้อที่ซ้ำหรือเกือบซ้ำกันออก "
        "เพื่อไม่ให้ข้อมูลทดสอบรั่วไปอยู่ในข้อมูลเทรน"
    )

    st.subheader("ข้อจำกัด")

    st.markdown(
        "- โมเดลประเมินจาก **รูปแบบของหัวข้อข่าว** "
        "ไม่ได้ค้นหาหรือยืนยันข้อเท็จจริงจากแหล่งข่าว\n"
        "- ข่าวจริงที่ใช้ถ้อยคำคล้ายข่าวปลอม เช่น ข่าวสินเชื่อหรือแจกเงิน "
        "อาจถูกทายผิด\n"
        "- ข่าวในหัวข้อใหม่ที่ไม่เคยมีในข้อมูลเทรนอาจแม่นยำน้อยกว่าที่วัดได้"
    )

# ==========================================
# FOOTER
# ==========================================

st.divider()

st.caption(
    f"Thai Fake News Detection | WangchanBERTa v2 "
    f"(Test Accuracy {MODEL_ACCURACY:.2f}%)"
)
