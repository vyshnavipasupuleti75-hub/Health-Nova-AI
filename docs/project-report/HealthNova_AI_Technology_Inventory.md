# HealthNova AI — Technology Inventory

Audit date: 2026-10-17. Versions are the **installed** versions read from `node_modules` or checked in the project virtual environment. "Not found" means the repository was searched and nothing was present.

## Runtime
| Item | Version |
| --- | --- |
| Node.js | 24.18.0 |
| npm | 11.16.0 |
| Python | 3.12.10 |

## Backend packages (installed)
| Package | Version |
| --- | --- |
| express | 5.2.1 |
| mongoose | 9.9.1 |
| jsonwebtoken | 9.0.3 |
| bcrypt | 6.0.0 |
| cors | 2.8.6 |
| multer | 2.2.0 |
| dotenv | 17.4.2 |
| pdf-parse | 2.4.5 |
| tesseract.js | 6.0.1 |
| jimp | 1.6.1 |
| web-push | 3.6.7 |
| google-auth-library | 11.0.0 |
| nodemon | 3.1.14 |

## Frontend packages (installed)
| Package | Version |
| --- | --- |
| react | 19.2.8 |
| react-dom | 19.2.8 |
| vite | 8.2.0 |
| react-router-dom | 7.18.2 |
| axios | 1.19.0 |
| recharts | 3.10.1 |
| react-hook-form | 7.84.0 |
| react-icons | 5.7.0 |
| three | 0.186.1 |
| @vitejs/plugin-react | 6.0.5 |

## ML service (Python)
| Package | Version |
| --- | --- |
| python | 3.12.10 |
| fastapi | 0.143.3 |
| uvicorn | 0.54.0 |
| scikit-learn | 1.9.1 |
| xgboost | 3.4.1 |
| pandas | 3.0.6 |
| numpy | 2.5.4 |
| joblib | 1.6.0 |

## Database and external services
| Item | Status |
| --- | --- |
| MongoDB via Mongoose | Implemented; server version and hosting Not verified |
| Google Gemini (REST, no SDK) | Implemented; default model alias `gemini-flash-latest`; no live call made in this audit |
| Google Sign-In (google-auth-library) | Implemented |
| Web Push (VAPID) | Implemented |
| Tesseract.js OCR | Implemented (local, no network) |
| Python ML service (FastAPI, loopback) | Implemented |

## Machine-learning and technique status
| Technique | Status |
| --- | --- |
| Random Forest (in sklearn Pipeline) | Implemented — the only deployed model (version 1.0.0-b58b3c856a52) |
| scikit-learn Pipeline (FunctionTransformer, SimpleImputer, RandomForest) | Implemented |
| XGBoost | Partial — trained and compared; not saved or served |
| Logistic Regression, SVM, ExtraTrees, Gradient Boosting | Partial — only in `ml-service/scripts/model_ceiling.py` (experiment, not deployed) |
| Decision Tree (single) | Not found as a standalone model (trees exist only inside the forest) |
| Neural network / deep learning | Not found |
| Probability calibration | Not implemented (model is uncalibrated) |
| Rule-based reference-range engine and clinical rules | Implemented — deterministic, **not** machine learning |
| Threshold logic (severity weights, risk level) | Implemented — deterministic |
| OCR (Tesseract.js) | Implemented |
| NLP | Not found as a trained model; text handling is regular-expression and alias matching |
| Generative AI (Gemini) | Implemented for explanation and chat; output validated for explanation only |

Model card (`ml-service/models/1.0.0-b58b3c856a52/model_card.json`, selected model: random_forest): held-out test accuracy 65.8% is below the 71.1% majority-class baseline; ROC-AUC 0.733; uncalibrated. The model is not clinically validated.

## Configuration key names (values intentionally omitted)
- backend/.env.example: PORT, MONGO_URI, JWT_SECRET, CLIENT_URL, GOOGLE_CLIENT_ID, AI_PROVIDER, GEMINI_API_KEY, GEMINI_MODEL, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, ML_SERVICE_URL, ML_SERVICE_API_KEY, ML_SERVICE_TIMEOUT_MS
- ml-service/.env.example: ML_SERVICE_API_KEY
- frontend/.env.example: VITE_API_URL, VITE_DEV_PORT, VITE_GOOGLE_CLIENT_ID

## Ports and scripts
Backend, frontend dev server and ML service (loopback :8001) ports are set by configuration; see the root, backend and frontend `package.json` scripts and `ml-service/scripts/*.ps1`.

## Checks executed in this audit
- Backend tests: 177 total, 175 passed, 0 failed, 2 skipped.
- Frontend tests: 51 passed. Production build: 727 modules.
- ML service tests: 28 passed.

## Checked and not found
Rate limiting, helmet / security headers, account lockout, multi-factor authentication, CI configuration, lint configuration, HTTP-level (route) tests, frontend component tests, Docker files, HIPAA / ABDM compliance artefacts, clinical validation.

Report companion: 42 findings table rows and 38 viva questions.
