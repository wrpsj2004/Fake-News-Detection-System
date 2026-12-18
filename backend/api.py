"""FastAPI backend for the React frontend in frontend/.

Run:  uvicorn api:app --reload
Docs: http://127.0.0.1:8000/docs

If frontend/dist exists (after `npm run build` in frontend/), this server
also serves the built web app at http://127.0.0.1:8000/.

Every check is saved to SQLite, but /api/history and /api/stats are private:
they answer requests from this machine, or requests with the header
`Authorization: Bearer <ADMIN_TOKEN>` when the ADMIN_TOKEN environment
variable is set. Visitors keep their own history in the browser.
"""

import os
import secrets
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, StringConstraints

from .database import init_db, save_prediction, get_history, get_statistics
from .evidence import (
    MIN_SIMILARITY,
    STRONG_SIMILARITY,
    VERY_SIMILAR,
    conflicts_with,
    find_similar,
    index_size,
    load_index
)
from .predictor import (
    DEVICE,
    HIGH_CONFIDENCE,
    LOW_CONFIDENCE,
    MAX_INPUT_CHARS,
    MODEL_ACCURACY,
    MODEL_NAME,
    explain_news,
    load_model,
    predict_news
)

FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"

Label = Literal["ข่าวปลอม", "ข่าวจริง"]


@asynccontextmanager
async def lifespan(_app):
    init_db()
    load_model()   # โหลดโมเดลครั้งเดียวตอนเริ่ม server
    load_index()   # ดัชนีข่าวที่ AFNC เคยตรวจสอบ
    yield


app = FastAPI(
    title="Thai Fake News Detection API",
    version="2.0.0",
    lifespan=lifespan
)


# ==========================================
# ACCESS TO SAVED HISTORY
# ==========================================

LOOPBACK = {"127.0.0.1", "::1", "localhost"}


def require_admin(request: Request):
    """ประวัติรวมของทุกคนดูได้เฉพาะเจ้าของระบบ ไม่เปิดให้ผู้ใช้ทั่วไป"""
    if request.client and request.client.host in LOOPBACK:
        return
    token = os.environ.get("ADMIN_TOKEN")
    header = request.headers.get("authorization", "")
    if token and secrets.compare_digest(header.encode(), f"Bearer {token}".encode()):
        return
    raise HTTPException(status_code=403, detail="Forbidden")


# ==========================================
# SCHEMAS
# ==========================================

class PredictRequest(BaseModel):
    title: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True,
            min_length=1,
            max_length=MAX_INPUT_CHARS
        )
    ]


class WordWeight(BaseModel):
    text: str
    # > 0 ทำให้โน้มไปทางข่าวปลอม, < 0 ไปทางข่าวจริง, None = ช่องว่าง
    weight: float | None


class FactCheck(BaseModel):
    title: str
    verdict: Literal["ข่าวปลอม", "ข่าวจริง", "ข่าวบิดเบือน"]
    date: str | None
    link: str
    similarity: float


class PredictResponse(BaseModel):
    title: str
    result: Label
    confidence: float
    confidence_level: Literal["high", "medium", "low"]
    fake_probability: float
    real_probability: float
    processed_text: str
    similar: list[FactCheck]
    # ข่าวที่ AFNC ตรวจสอบแล้วและคล้ายมาก (>= STRONG_SIMILARITY) ให้ผลต่างจากโมเดล
    evidence_conflict: bool


class ExplainResponse(BaseModel):
    words: list[WordWeight]


class HistoryItem(BaseModel):
    id: int
    title: str
    result: Label
    confidence: float
    fake_probability: float
    real_probability: float
    created_at: str


class Stats(BaseModel):
    total: int
    real: int
    fake: int


class ModelInfo(BaseModel):
    model: str
    accuracy: float
    device: str
    max_input_chars: int
    low_confidence: float
    high_confidence: float
    fact_checks: int
    min_similarity: float
    strong_similarity: float
    very_similar: float


# ==========================================
# API
# ==========================================

@app.get("/api/info", response_model=ModelInfo)
def info():
    return ModelInfo(
        model=MODEL_NAME,
        accuracy=MODEL_ACCURACY,
        device=DEVICE.type,
        max_input_chars=MAX_INPUT_CHARS,
        low_confidence=LOW_CONFIDENCE,
        high_confidence=HIGH_CONFIDENCE,
        fact_checks=index_size(),
        min_similarity=MIN_SIMILARITY,
        strong_similarity=STRONG_SIMILARITY,
        very_similar=VERY_SIMILAR
    )


@app.post("/api/predict", response_model=PredictResponse)
def predict(request: PredictRequest):
    # def ธรรมดา (ไม่ใช่ async) เพื่อให้ FastAPI รันโมเดลใน threadpool
    result = predict_news(request.title)

    save_prediction(
        title=request.title,
        processed_text=result["processed_text"],
        prediction=result["result"],
        confidence=result["confidence"],
        fake_probability=result["fake_probability"],
        real_probability=result["real_probability"]
    )

    similar = find_similar(request.title)

    return PredictResponse(
        title=request.title,
        **result,
        similar=similar,
        evidence_conflict=conflicts_with(result["result"], similar)
    )


@app.post("/api/explain", response_model=ExplainResponse)
def explain(request: PredictRequest):
    # แยกจาก /api/predict เพราะใช้เวลานานกว่า (โมเดลต้องอ่านหัวข้อราว 160 แบบ)
    # หน้าเว็บจึงแสดงผลตัดสินได้ทันที แล้วค่อยแสดงคำที่มีผลตามมา
    return ExplainResponse(words=explain_news(request.title))


@app.get("/api/history", response_model=list[HistoryItem], dependencies=[Depends(require_admin)])
def history(limit: Annotated[int, Query(ge=1, le=1000)] = 100):
    return [
        HistoryItem(
            id=row[0],
            title=row[1],
            result=row[2],
            confidence=row[3],
            fake_probability=row[4],
            real_probability=row[5],
            created_at=row[6]
        )
        for row in get_history(limit=limit)
    ]


@app.get("/api/stats", response_model=Stats, dependencies=[Depends(require_admin)])
def stats():
    total, real, fake = get_statistics()
    return Stats(total=total, real=real, fake=fake)


@app.get("/api/{path:path}", include_in_schema=False)
def api_not_found(path):
    raise HTTPException(status_code=404, detail="Not found")


# ==========================================
# BUILT FRONTEND (production)
# ==========================================

@app.get("/{path:path}", include_in_schema=False)
def frontend(path):
    if not FRONTEND_DIST.is_dir():
        raise HTTPException(
            status_code=404,
            detail="Frontend not built. Run `npm run build` in frontend/, "
                   "or use the Vite dev server on port 5173."
        )

    file = (FRONTEND_DIST / path).resolve()
    if path and file.is_file() and file.is_relative_to(FRONTEND_DIST):
        return FileResponse(file)

    # เส้นทางของ React Router เช่น /history ให้ส่ง index.html
    return FileResponse(FRONTEND_DIST / "index.html")
