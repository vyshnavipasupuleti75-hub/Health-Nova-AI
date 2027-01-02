# Health Nova AI

Health Nova AI is a full-stack project for medical report uploads, visual health analysis, profile management, and an educational healthcare assistant. It contains a React frontend, an Express/MongoDB backend, and an optional Python ML screening service. ML outputs are experimental and are not a diagnosis or a substitute for clinical care.

## Project layout

- `frontend/` — React and Vite user interface and frontend tests.
- `backend/` — Express API, authentication, report processing, and backend tests.
- `ml-service/` — FastAPI service, model code, tests, and required pre-trained model artifacts under `models/`.
- `docs/` and service `docs/` / `reports/` — architecture, evaluation, safety, and project documentation.
- `backend/uploads/` — runtime uploads; user files are ignored by Git.

Raw health datasets, local environment files, generated screenshots, virtual environments, and caches are excluded from Git. The checked-in ML checkpoints and their model cards remain available for running the optional ML service. Training scripts may need separately obtained source data; see `ml-service/data/raw/SOURCE.md` and `RETRIEVAL_VERIFICATION.md` for provenance and licensing notes before obtaining or using any dataset. Those raw-data files are intentionally not included in this repository.

## Requirements

- Git
- Node.js and npm (a current Node.js LTS release is recommended)
- Python 3.12 for the ML service
- A MongoDB database, local or hosted

## Install and configure

Clone the private repository, then install the JavaScript dependencies from the project root:

```bash
git clone <your-private-repository-url>
cd Health-Nova-AI
npm run install:all
```

Create local environment files from the committed examples. Never put real credentials in an example file or commit a real `.env` file.

```bash
# macOS/Linux
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

```powershell
# Windows PowerShell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

Edit `backend/.env` and set at least:

- `MONGO_URI` — your MongoDB connection string.
- `JWT_SECRET` — a long, random secret used to sign sessions.
- `CLIENT_URL=http://localhost:5175` — the local frontend origin.

Google sign-in, Gemini, and web push settings are optional; configure them only if using those integrations. Keep credentials in your local environment file. `frontend/.env` can usually keep its example defaults for local development.

## Run the frontend and backend

From the project root, start both services:

```bash
npm run dev
```

Open the frontend at `http://localhost:5175`. The backend listens at `http://localhost:5000`; its health endpoint is `http://localhost:5000/api/health`.

You can also run either service separately:

```bash
npm run dev --prefix frontend
npm run dev --prefix backend
```

The backend requires a reachable MongoDB database and the values above in `backend/.env`.

## Run the optional ML service

The ML service listens on `127.0.0.1:8001`. Its checked-in model artifacts are sufficient for inference; training is optional. Create a Python 3.12 virtual environment and install the pinned dependencies:

```bash
cd ml-service
python -m venv .venv
```

Activate it, then install requirements:

```bash
# macOS/Linux
source .venv/bin/activate
python -m pip install -r requirements.txt
```

```powershell
# Windows PowerShell
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

In `backend/.env`, set `ML_SERVICE_URL=http://127.0.0.1:8001` and a long random `ML_SERVICE_API_KEY`. Set the **same** key in the shell that starts the ML service:

```powershell
# Windows PowerShell, in the activated ml-service environment
$env:ML_SERVICE_API_KEY = '<same-long-random-secret-as-backend>'
python -m uvicorn hn_ml.service:app --host 127.0.0.1 --port 8001
```

```bash
# macOS/Linux, in the activated ml-service environment
export ML_SERVICE_API_KEY='<same-long-random-secret-as-backend>'
python -m uvicorn hn_ml.service:app --host 127.0.0.1 --port 8001
```

The ML service is optional. Leave `ML_SERVICE_URL` empty to disable it. Do not use the research models for clinical decisions.

## Tests and build

Run the JavaScript test suites and frontend production build from the project root:

```bash
npm test
npm run build
```

Run ML service tests from `ml-service/` with its virtual environment active:

```bash
python -m pytest tests -q
```

## Team access

Keep the repository private. A repository owner or administrator can invite teammates from **GitHub repository → Settings → Collaborators** (sometimes shown under **Collaborators and teams**). Choose **Add people**, enter each teammate's GitHub username or email, select the least access they need, and send the invitation. They must accept the invitation before cloning the private repository.

## API and safety notes

- Authenticated report file access is scoped to the requesting user.
- OCR can identify unreadable or low-confidence pages; verify extracted results against the original report.
- The chatbot provides educational responses and does not diagnose.
- See `docs/ML.md` and `backend/docs/CLINICAL_REVIEW.md` for model limitations and open review items.
# Imaging research modalities

The report upload page remains for PDF blood/lab and pathology reports. Imaging research is a separate, explicit scan-type flow; JPEG/PNG uploads are never automatically classified or redirected between models. The backend modality validator accepts `cbc` and `pathology` only with PDF, and skin lesion, breast ultrasound, retinal fundus, chest X-ray, liver CT/ultrasound, thyroid ultrasound, and optional brain MRI only with JPEG/PNG.

Imaging model flags are off by default. Set the matching frontend, backend, and ML-service flags in their local `.env` files to expose/proxy a modality. Skin lesion (HAM10000) and breast ultrasound (BUSI) are the two locally installed image models. Retinal fundus, chest X-ray, liver CT/ultrasound, and thyroid ultrasound remain HTTP 503-gated until complete artifacts are installed. No prediction is fabricated. Responses are research and educational use only, not a medical diagnosis.

For a Colab-ready image-folder trainer that writes an artifact triplet under `out/<modality>/`, see [`ml-service/scripts/README.md`](ml-service/scripts/README.md). Review the dataset provenance and evaluation before installing any generated artifacts; training output alone does not enable a model.

- Download `health_nova_models.zip` from Colab into the repository root.
- Preview validation and checksums: `python ml-service/scripts/install_colab_models.py --zip health_nova_models.zip --dry-run`
- Install validated, complete triplets: `python ml-service/scripts/install_colab_models.py --zip health_nova_models.zip`

| Modality | Frontend | Backend | ML service |
| --- | --- | --- | --- |
| Skin lesion / skin cancer | `VITE_ENABLE_SKIN_LESION` | `ENABLE_SKIN_LESION_PREDICTION` | `ENABLE_SKIN_LESION_MODEL` |
| Breast ultrasound / breast cancer | `VITE_ENABLE_BREAST_ULTRASOUND` | `ENABLE_BREAST_ULTRASOUND_PREDICTION` | `ENABLE_BREAST_ULTRASOUND_MODEL` |
| Retinal fundus / diabetes | `VITE_ENABLE_RETINAL_FUNDUS` | `ENABLE_RETINAL_FUNDUS_PREDICTION` | `ENABLE_RETINAL_FUNDUS_MODEL` |
| Chest X-ray / heart and chest research | `VITE_ENABLE_CHEST_XRAY` | `ENABLE_CHEST_XRAY_PREDICTION` | `ENABLE_CHEST_XRAY_MODEL` |
| Liver CT or ultrasound | `VITE_ENABLE_LIVER_CT_ULTRASOUND` | `ENABLE_LIVER_CT_ULTRASOUND_PREDICTION` | `ENABLE_LIVER_CT_ULTRASOUND_MODEL` |
| Thyroid ultrasound | `VITE_ENABLE_THYROID_ULTRASOUND` | `ENABLE_THYROID_ULTRASOUND_PREDICTION` | `ENABLE_THYROID_ULTRASOUND_MODEL` |
| Optional brain MRI | `VITE_ENABLE_BRAIN_MRI` | `ENABLE_BRAIN_MRI_PREDICTION` | `ENABLE_BRAIN_MRI_MODEL` |

## Running the Live Research ML Service

From the repository root, start the loopback ML service with:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-ml-service.ps1
```

The script starts Uvicorn on `127.0.0.1:8002`, reads the shared `ML_SERVICE_API_KEY` from the current process or `backend/.env`, and enables only skin lesion and breast ultrasound. Retinal fundus, chest X-ray, liver CT/ultrasound, and thyroid ultrasound remain disabled and return HTTP 503. The script prints the service PID after `/health` responds successfully. Start the backend and frontend separately using the normal project commands; the backend `.env` should point `ML_SERVICE_URL` at `http://127.0.0.1:8002` and use the same API key.

To start the ML service, backend, and frontend together from the repository root, run:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-dev.ps1
```

The launcher starts the ML service on `127.0.0.1:8002`, the backend on port `5000`, and Vite on port `5175`; it reuses healthy services already running on those ports. For newly started processes, it enables skin lesion and breast ultrasound in the frontend and backend, points the backend at the ML service, and leaves retinal fundus, chest X-ray, liver CT/ultrasound, thyroid ultrasound, and brain MRI disabled. The backend still requires the MongoDB URI configured in `backend/.env` to be reachable for authenticated app features. The committed `.env.example` defaults remain disabled.
