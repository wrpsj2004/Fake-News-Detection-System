# Thai Fake News Detection

A Thai news headline classifier and web app. Paste a Thai headline and the app estimates whether it is likely real or fake, using a fine-tuned **WangchanBERTa** model trained on fact-checked headlines from Thailand's Anti-Fake News Center.

The web app is a **React + TypeScript** frontend talking to a **FastAPI** backend that serves the model and stores prediction history in SQLite. A single-file Streamlit version is also included for quick demos.

> **สรุปภาษาไทย:** ระบบจำแนกหัวข้อข่าวภาษาไทยว่ามีแนวโน้มเป็นข่าวจริงหรือข่าวปลอม ด้วยโมเดล WangchanBERTa ที่ fine-tune จากหัวข้อข่าวที่ผ่านการตรวจสอบโดยศูนย์ต่อต้านข่าวปลอม ความแม่นยำบนชุดทดสอบรวม **90.10%** (ตัดคำตัดสินอย่าง “ข่าวปลอม อย่าแชร์!” ออกจากหัวข้อแล้ว เพื่อไม่ให้โมเดลอ่านคำตอบจากหัวข้อ) พร้อมเว็บแอป React + TypeScript ที่เรียกโมเดลผ่าน FastAPI และบันทึกประวัติการตรวจสอบลงฐานข้อมูล

## Results

All numbers are accuracy on headlines the model never saw during training. Verdict labels written into headlines (such as "ข่าวปลอม อย่าแชร์!", "Fake news, don't share!") are removed from training and test data, and AFNC headlines that are near-duplicates of each other or of the original data are removed, so the test sets do not leak into training.

| Model | Original test set (1,148) | New AFNC test set (1,438) | Combined (2,586) |
|---|---|---|---|
| TF-IDF + Logistic Regression (baseline) | 88.07% | – | – |
| WangchanBERTa v1 (original data) | 90.94% | 85.95% | 88.17% |
| **WangchanBERTa v2 (original + AFNC data, used in the app)** | **91.29%** | **89.15%** | **90.10%** |

v2 on the combined test set catches **91.88%** of fake headlines and **86.83%** of real ones. Real headlines are harder because about 78% of AFNC's fact-checks are fake news. The original dataset has 43 test headlines with a near-identical headline in its training split; without them v2 scores 89.97% combined. Full results are in [`reports/`](reports/).

## What I found

- **Classical models plateau around 89–90%.** TF-IDF with word and character n-grams, Logistic Regression, Linear SVM and a stacked ensemble all landed between 88% and 90% in 5-fold cross-validation.
- **Most remaining errors need world knowledge, not better text features.** Real and fake headlines often share the same wording (for example, bank loan announcements), so a headline-only model cannot always tell them apart.
- **Better Thai word segmentation barely helps.** Replacing `newmm` with the OpenThai LATTE segmenter gave about +0.1–0.2 points, within noise.
- **A transformer helps.** Fine-tuning WangchanBERTa added about 3 points over the TF-IDF baseline. Averaging 3 seeds did not help further, because the models make the same mistakes.
- **The data drifts over time.** The v1 model, trained on the original (older) data, drops to 85.95% on recent headlines. Adding 7,188 recent headlines from the Anti-Fake News Center raised that to 89.15%, and the older test set improved too (90.94% to 91.29%).
- **Check what the model is really reading.** About half of AFNC's post titles start with the verdict, such as "ข่าวปลอม อย่าแชร์!" ("Fake news, don't share!"). The first v2 was trained with these labels left in, so it learned to read the label: it scored 99.65% on labelled test headlines but 87.99% on the same headlines without the label, and its reported 91.64% was too high. The word-importance view in the app made this visible, because "ปลอม" (fake) and "แชร์" (share) were its most important words. After removing the labels (and 6 posts whose label contradicted their title) and retraining, v2 scores 91.26% on headlines that none of the models had seen, against 89.52% for the first v2 and 90.08% for v1.
- **More data is not automatically better.** A public health-news dataset (LimeSoda) in a different style made the model slightly worse, so it was not used.
- **Showing evidence is more reliable than the model alone, when evidence exists.** For 17% of new test headlines, a fact-check with similarity 0.5 or more already exists, and its verdict matched the true label 98.4% of the time (96.7% at 0.4 or more, covering 33%). The app shows these matches and warns when they disagree with the model.
- **SHAP explanations are more faithful than leave-one-out.** Deleting the 3 words that Kernel SHAP rated most important lowered the model's log-odds by 3.41 on average, against 2.99 for removing one word at a time and 0.45 for 3 random words (200 test headlines).

## How it works

```
React + TypeScript (frontend/)                FastAPI (api.py)
┌─────────────────────────────┐   POST /api/predict   ┌──────────────────────────────────────────┐
│ /             Check news    │ ────────────────────▶ │ WangchanBERTa verdict (predictor.py)     │
│ /result       Report        │                       │ similar AFNC fact-checks (evidence.py)   │
│ /history      History       │                       │ save result to SQLite (database.py)      │
│ /history/:id  Report        │   POST /api/explain   │                                          │
│ /about        About         │ ────────────────────▶ │ word importance, Kernel SHAP             │
│                             │   GET /api/history    │                                          │
│                             │ ◀──────────────────── │                                          │
└─────────────────────────────┘        JSON           └──────────────────────────────────────────┘
```

Each check gives three things:

1. **Verdict.** WangchanBERTa estimates the probability that the headline is fake or real. Predictions below 70% confidence are shown as "unsure".
2. **Evidence.** The headline is compared with about 13,000 headlines the Anti-Fake News Center (AFNC) has already fact-checked, using character n-gram TF-IDF similarity. Matches with similarity 0.4 or more are listed with AFNC's verdict, the date and a link to the fact-check. If a match has similarity 0.5 or more, the app shows AFNC's verdict as the answer instead of the model's, because those matches agreed with the true label 98.4% of the time in testing. Verdict labels such as "ข่าวปลอม อย่าแชร์!" are removed from AFNC titles before comparing, so headlines match on content.
3. **Explanation.** The headline is split into Thai words (PyThaiNLP `newmm`) and Kernel SHAP estimates how much each word pushed the model towards fake or real, by scoring about 160 versions of the headline with different words removed. Words are highlighted red (towards fake) or green (towards real) on the full report page, shown only when the answer comes from the model. This runs as a separate request, so the verdict appears first.

The web app has four pages:

- **Check news** (`/`): enter a headline or pick an example. The result appears next to the input: the verdict, its confidence, where it falls on a real-to-fake probability scale, a short explanation and suggested next steps. The most recent checks are shown on the scale at the top of the page. Press Ctrl + Enter to check.
- **Report** (`/result`, `/history/:id`): the full report for the latest check or a past one: verdict, probability scale, matching AFNC fact-checks, highlighted words and report details, with a button to copy the result. Word highlights are not stored, so a past check's report offers to check the headline again to see them.
- **History** (`/history`): the visitor's own checks, kept in their browser (localStorage, up to 200). Search by text or report ID (such as TFN-0042), filter by result, sort by date or confidence, open a report, download as CSV or clear it.
- **About** (`/about`): how the system works, accuracy and limitations.

The pages work on phones. Interactive API docs are at `/docs` while the backend is running.

The server also saves every check to SQLite (`database/fake_news.db`) so the owner can review usage. Visitors cannot read it: `/api/history` and `/api/stats` answer only requests from the server machine itself, or requests with `Authorization: Bearer <ADMIN_TOKEN>` when the `ADMIN_TOKEN` environment variable is set. The page tells visitors that checks are saved.

## Getting started

Requirements: Python 3.12 and Node.js 22.12 or later. An NVIDIA GPU is recommended for training; the app also runs on CPU.

```bash
git clone https://github.com/wrpsj2004/Fake-News-Detection-System.git
cd Fake-News-Detection-System
python -m venv .venv
.venv\Scripts\activate          # Windows
# source .venv/bin/activate     # macOS / Linux

# For GPU training, install the CUDA build of PyTorch first:
pip install torch==2.11.0 --index-url https://download.pytorch.org/whl/cu128
pip install -r requirements.txt
```

### Train the model

The trained weights (about 400 MB) are not stored in this repository because they exceed GitHub's file size limit, so train the model once before running the app:

```bash
python src/train_wangchanberta_combined.py
```

This downloads the base model from Hugging Face, fine-tunes it for 3 epochs and saves it to `models/wangchanberta_v2/`. It took about 45 minutes on a GTX 1650 (4 GB).

### Run the app

During development, start the backend and the frontend together with one command:

```bash
cd frontend
npm install        # first time only
npm run dev:all
# open http://localhost:5173 once Vite prints its URL
```

`dev:all` starts the API with the project's `.venv`, waits until the model has loaded (about 10 seconds), then starts Vite, which forwards `/api` requests to port 8000. Press Ctrl + C to stop both. To run them in separate terminals instead, use `npm run dev:api` and `npm run dev`.

To serve everything from one server, build the frontend once. `api.py` then serves the built pages too:

```bash
cd frontend && npm run build && cd ..
uvicorn api:app
# open http://127.0.0.1:8000
```

The Streamlit version uses the same model and history database:

```bash
streamlit run app.py
```

## Deploy

### This computer + Cloudflare Tunnel (free)

`docker-compose.yml` runs the image on this computer together with `cloudflared`, which publishes it on your domain through a [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/). No open ports or public IP are needed; the site is up while the computer and Docker are running. Build from a folder that has the trained weights and the AFNC download (see Fly.io below).

1. Add the domain to a free Cloudflare account and change its nameservers at the registrar to the two Cloudflare gives you.
2. Create the tunnel with the [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) CLI (no Zero Trust plan needed):

   ```bash
   cloudflared tunnel login                                   # pick your domain in the browser
   cloudflared tunnel create thaifakenews
   cloudflared tunnel route dns thaifakenews example.com      # points the domain at the tunnel
   cloudflared tunnel token thaifakenews                      # prints TUNNEL_TOKEN
   ```

3. Create `.env` next to `docker-compose.yml` (it is git-ignored):

   ```
   TUNNEL_TOKEN=<output of cloudflared tunnel token>
   ADMIN_TOKEN=<a long random string>
   ```

4. Start both containers; they restart on their own whenever Docker starts:

   ```bash
   docker compose up -d --build
   ```

Check locally at http://127.0.0.1:8000. To update after a code change, run the same command again. The history database is kept in the `history` Docker volume.

### Fly.io

The repository includes a `Dockerfile` and `fly.toml` for [Fly.io](https://fly.io). The image holds the built frontend, the API, the model weights and the AFNC index, and runs on CPU in 2 GB of RAM. Checks take under a second; the word highlights take several seconds on CPU.

Build from a folder that has the trained weights in `models/wangchanberta_v2/` (they are not in git) and the full AFNC download in `data/external/afnc/afnc_posts.csv` (`python src/fetch_afnc.py`). `fly deploy` uploads this folder, filtered by `.dockerignore`.

1. Install [flyctl](https://fly.io/docs/flyctl/install/) and sign in with `fly auth login`.
2. In `fly.toml`, change `app` to a unique name. The site will also be at `https://<name>.fly.dev`.
3. Create the app, a volume for the history database and the admin token, then deploy:

   ```bash
   fly apps create <name>
   fly volumes create history --region sin --size 1
   fly secrets set ADMIN_TOKEN=<a long random string>
   fly deploy
   ```

4. Add your domain and create the DNS records that `fly certs add` prints (usually A and AAAA records for the root domain, or a CNAME to `<name>.fly.dev` for a subdomain such as `www`):

   ```bash
   fly certs add example.com
   fly certs show example.com   # repeat until the certificate is issued
   ```

To read the saved history: `curl -H "Authorization: Bearer <ADMIN_TOKEN>" "https://example.com/api/history?limit=100"`.

`fly.toml` keeps one machine running, because starting a stopped machine loads the model and takes about 30 seconds. Set `auto_stop_machines = "stop"` and `min_machines_running = 0` to pay less and accept that delay.

The AFNC headlines shown as evidence come from a source that does not publish a licence (see [Data](#data)). Check its terms before running a public site.

To test the image locally:

```bash
docker build -t thai-fake-news .
docker run -p 8000:8000 -v tfn-history:/app/database thai-fake-news
# open http://127.0.0.1:8000
```

## Reproducing the pipeline

| Step | Script | Output |
|---|---|---|
| Clean the raw dataset, drop duplicates and conflicting labels | `src/clean_dataset.py` | `data/processed/clean_dataset.csv` |
| Thai word segmentation (newmm) | `src/preprocess_dataset.py` | `data/processed/tokenized_dataset.csv` |
| TF-IDF features | `src/prepare_features.py` | `data/processed/X_*_tfidf.npz` |
| Baseline models | `src/train_models.py` | `models/*.joblib`, `reports/model_comparison.csv` |
| WangchanBERTa v1 | `src/train_wangchanberta.py` | `models/wangchanberta/` |
| Seed-ensemble experiment | `src/train_wangchanberta_ensemble.py` | `reports/wangchanberta_ensemble_results.csv` |
| Fetch Anti-Fake News Center headlines | `src/fetch_afnc.py` | `data/external/afnc/afnc_posts.csv` |
| Remove verdict labels from titles, keep only new, non-duplicate headlines | `src/build_afnc_dataset.py` | `data/processed/afnc_new.csv` |
| WangchanBERTa v2 | `src/train_wangchanberta_combined.py` | `models/wangchanberta_v2/` |
| Compare v1 and v2 on the same test sets | `src/compare_wangchanberta_models.py` | `reports/wangchanberta_model_comparison.csv` |

Run every script from the project root. All splits use `random_state=42`, so the test sets are identical across experiments.

## Data

| Source | Headlines used | Labels |
|---|---|---|
| Original dataset (`data/raw/dataset.csv`) | 5,738 after cleaning | real 2,994 / fake 2,744 |
| [Anti-Fake News Center](https://www.antifakenewscenter.com/), fetched through its public WordPress API | 7,188 new after removing verdict labels, duplicates and near-duplicates | real 1,561 / fake 5,627 |

- Labels come from the fact-check tags on each Anti-Fake News Center post. Headlines tagged "distorted" were left out because treating them as fake made real headlines harder to classify.
- About half of the post titles state the verdict, for example "ข่าวปลอม อย่าแชร์! ..." ("Fake news, don't share! ..."). These labels are removed before training (`strip_verdict` in `evidence.py`). Posts whose title states a different verdict from their tag, and titles that still mention fake news after cleaning (mostly articles about fake news in general), are dropped.
- The fetch script follows the site's `robots.txt`, requests 100 posts per call and waits 2 seconds between requests.
- Only headlines are used. The fact-check text under each post states the verdict, so using it would leak the answer.
- The evidence search uses the full AFNC download (`data/external/afnc/afnc_posts.csv`, about 13,400 headlines including "distorted" ones) when it exists, and otherwise the committed `data/processed/afnc_new.csv` (about 7,300 headlines). Run `python src/fetch_afnc.py` to get the full set.
- The Anti-Fake News Center does not publish a licence for its content. The headlines in this repository are included for research and educational use only. Please check the source's terms before reusing them.

## Limitations

- The model judges the **wording of a headline**. It does not search for or verify facts, so it should support human judgement, not replace it.
- Real headlines that sound like scams, such as loan or cash-handout announcements, are the most common errors.
- Topics that never appeared in the training data may be less accurate than the test results suggest.
- The model was trained on headlines up to November 2026 and will need retraining as new types of fake news appear.

## Project structure

```
frontend/               React + TypeScript web app (Vite, Tailwind CSS, React Router)
  src/pages/            Check news, Report, History and About pages
  src/components/       Result panel, probability scale, AFNC matches, word highlights, shared UI
  src/lib/              Typed API client, browser history, types, formatting
  scripts/              Dev helpers used by npm run dev:all
api.py                  FastAPI backend: /api/predict, /api/explain, /api/info; /api/history and /api/stats for the owner only
predictor.py            Model loading, prediction and SHAP word importance, shared by api.py and app.py
evidence.py             Search for similar headlines AFNC has already fact-checked
database.py             SQLite prediction history
app.py                  Streamlit version of the app
Dockerfile, fly.toml    Container image and Fly.io config (see Deploy)
docker-compose.yml      Run on this computer behind a Cloudflare Tunnel (see Deploy)
requirements-api.txt    Runtime dependencies for the deployed API
src/                    Data, training and evaluation scripts
data/raw/               Original dataset
data/processed/         Cleaned data, features and the AFNC subset
models/                 Baseline models and WangchanBERTa config/tokenizer
reports/                Accuracy and confusion-matrix results
.streamlit/config.toml  App theme
```

## Tech stack

- **Machine learning:** Python · PyTorch · Hugging Face Transformers · WangchanBERTa · scikit-learn · PyThaiNLP · pandas
- **Backend:** FastAPI · Pydantic · SQLite
- **Frontend:** React 19 · TypeScript · Vite · Tailwind CSS · React Router
- **Alternative UI:** Streamlit
