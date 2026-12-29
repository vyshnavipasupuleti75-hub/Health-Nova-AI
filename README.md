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
