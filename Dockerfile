# Thai Fake News Detection: FastAPI backend + built React frontend in one image.
#
# The model weights (models/wangchanberta_v2/model.safetensors) are not in git,
# so build from a folder where they exist (`fly deploy` uploads the local folder).

# ---- 1. Build the frontend ----
FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---- 2. Python runtime ----
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONIOENCODING=utf-8 \
    TZ=Asia/Bangkok \
    HF_HUB_OFFLINE=1 \
    TRANSFORMERS_OFFLINE=1

# tzdata so saved check times are in Thai time
RUN apt-get update \
    && apt-get install -y --no-install-recommends tzdata \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# CPU-only PyTorch is much smaller than the default CUDA build
RUN pip install --no-cache-dir torch==2.11.0 --index-url https://download.pytorch.org/whl/cpu
COPY requirements-api.txt .
RUN pip install --no-cache-dir -r requirements-api.txt

COPY api.py predictor.py evidence.py database.py ./
COPY models/wangchanberta_v2/ models/wangchanberta_v2/
COPY data/processed/afnc_new.csv data/processed/
COPY data/external/afnc/afnc_posts.csv data/external/afnc/
COPY --from=web /web/dist frontend/dist

# SQLite history lives here; mount a persistent volume on this path.
# World-writable because Hugging Face Spaces runs the container as uid 1000, not root.
RUN mkdir -p database && chmod 777 database
VOLUME ["/app/database"]

EXPOSE 8000
# One worker: each worker loads its own copy of the model
CMD ["uvicorn", "api:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
