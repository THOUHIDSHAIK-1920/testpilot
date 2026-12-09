# AI-Powered Intelligent Software Testing Framework for Movie Ticket Booking Applications Using Hybrid AI and Playwright Automation

A full-stack, SaaS-grade intelligent software testing platform combining **LLM-driven test case design & root-cause analysis** (with transparent deterministic/rule-based fallbacks), **Python FastAPI + scikit-learn ML self-healing locators** (TF-IDF + Cosine similarity + DOM tree path + Agglomerative/K-Means clustering), **Playwright TypeScript Page Object automation**, **pixelmatch visual seat map validation**, **SQLite persistence**, and a **React + Tailwind + Recharts + Framer Motion analytics dashboard**.

---

## Architecture Overview

The platform cleanly separates four independent components so the React UI can be deployed to **Vercel** while the Node/Playwright worker, Python ML engine, and Movie Booking SUT run locally or on separate backend containers:

| Component | Path | Port | Responsibility |
| :--- | :--- | :---: | :--- |
| **Testing Platform UI** | `/frontend` | `5173` | React + TypeScript + Vite + Tailwind + Lucide + Recharts + Framer Motion SaaS UI (8 pages) |
| **Platform Backend & Playwright Worker** | `/backend` | `4100` | Node.js + Express + SQLite (`backend/data/framework.db`), REST APIs, spec compiler (`tsc` + `--list`), Playwright runner, `pixelmatch` visual diffing, report exports |
| **Python ML Service** | `/ai-service` | `8100` | FastAPI + scikit-learn (`TfidfVectorizer`, `cosine_similarity`, `AgglomerativeClustering`, `KMeans`, `RandomForestClassifier`) |
| **Demo Movie Booking SUT** | `/sut` | `3100` | React + Vite + Express + SQLite (`sut/cinema.db`) — 7 views with Locator-Change Mode (`v2`) & 8 toggleable bugs |
| **Playwright POM & Specs** | `/src`, `/tests` | — | Page Objects (`LoginPage`, `MoviePage`, `SeatSelectionPage`, `PaymentPage`, `ConfirmationPage`), self-healing fixtures, custom reporter |

---

## Key Modules Implemented

1. **Module 1: AI Test Case Design & Planning (`/generator`)**
   - Converts plain-English movie booking scenarios (e.g., *"User logs in, selects a movie, chooses two seats E7 and E8, completes payment using a card and receives a booking confirmation."*) into Positive, Negative, and Boundary test cases.
   - Clearly tags generation source (`LLM (Gemini)`, `LLM (OpenAI)`, or `Rule-Based Fallback` — never disguising fallback rules as live LLM output).
   - Supports inline editing, creation, deletion, scenario regeneration, JSON/CSV export, and **Playwright TypeScript spec compilation + validation** (`tsc --noEmit` + `npx playwright test --list`), calculating Generation Accuracy (`Valid runnable tests / Total generated tests × 100`).

2. **Module 2: Playwright Automation & Demo Movie Booking SUT (`/execution` & `/sut`)**
   - Full React + Express + SQLite movie booking application: Login → Movie Listing → Movie Details → Showtime Selection → Interactive 10×10 Seat Map (Available / Selected / Booked) → Payment → Booking Confirmation (`CB-*`).
   - Enforces pre-booked seat protection, max 6 seats per booking, dynamic price calculation, and card validation (all toggleable via **Bug-Injection Mode** to demonstrate real defect detection).
   - Supports Smoke (`@smoke`), Regression (`@regression`), Parallel Workers (`1–8`), Retries (`0–3`), and live Playwright stdout & artifact streaming.

3. **ML Self-Healing Locators (`/healing`)**
   - Captures DOM features (`tag`, `id`, `classes`, `text`, `attributes`, `parentPath`, `siblings`) and queries Python FastAPI `POST /heal`.
   - Computes TF-IDF n-gram cosine similarity, structural DOM tree path LCS similarity, semantic attribute score, and Agglomerative/K-Means clustering.
   - Applies a configurable confidence threshold: heals when score ≥ threshold (e.g., `#pay-btn` → `[data-testid="pay-now"]`), and cleanly rejects & reports the original failure when confidence is insufficient.

4. **Visual Seat Map Validation (`/visual`)**
   - Launches headless Playwright on the 10×10 seat grid, compares against stored baseline PNGs using `pixelmatch`, generates a visual diff highlight overlay, and verifies DOM invariants (Available / Selected / Booked counts, booked-seat lock, and dynamic total price).

5. **Module 3: AI Root-Cause Analysis (`/rca`)**
   - Collects failure errors, stack traces, browser console logs, API network logs, and DOM snapshots.
   - Classifies every failure into one of 5 categories (`Locator change`, `Application bug`, `Data issue`, `Timing issue`, `Environment issue`) with probable root cause, suggested fix, severity, and transparent LLM vs Deterministic Fallback badge.

6. **Reporting & Analytics Dashboard (`/overview` & `/analytics`)**
   - Computes all KPIs and 6 Recharts visualizations strictly from persisted SQLite execution runs (showing honest empty states before executions exist).
   - Supports one-click **HTML**, **JSON**, and **CSV** report downloads.

---

## Windows Setup & Execution Commands

### Prerequisites
- **Node.js** `v22+` (uses built-in `node:sqlite`) and **npm**
- **Python** `3.10+` with `venv` and `pip`

### 1. Clone & Configure Environment
```powershell
cd C:\smilewell\movie-ticket-ai-testing
Copy-Item .env.example .env
# Optional: Edit .env to set LLM_PROVIDER=gemini (GEMINI_API_KEY=...) or LLM_PROVIDER=openai (OPENAI_API_KEY=...)
```

### 2. Full Setup (Installs Frontend, Backend, SUT, Python `.venv`, and Playwright Chromium)
```powershell
npm run setup
```

### 3. Run All 4 Services Together (Local Development)
```powershell
npm run dev
```
This starts:
- **SaaS Testing Platform UI**: `http://localhost:5173`
- **Demo Movie Booking SUT**: `http://127.0.0.1:3100`
- **Platform REST API**: `http://127.0.0.1:4100/api/health`
- **Python FastAPI ML Service**: `http://127.0.0.1:8100/health`

### Individual Service & Test Commands
| Command | Purpose |
| :--- | :--- |
| `npm run start:sut` | Start the React + Express + SQLite CineBook Pro SUT (`:3100`) |
| `npm run start:ai` | Start the Python FastAPI + scikit-learn ML service (`:8100`) |
| `npm run start:backend` | Start the Node.js + Express + SQLite Platform Backend (`:4100`) |
| `npm run start:frontend` | Start the React Vite SaaS Dashboard (`:5173`) |
| `npm run build` | Build SUT client, Backend TypeScript, and Frontend production bundle |
| `npm run typecheck` | Run TypeScript typechecking across Root, Backend, Frontend, and SUT |
| `npm test` | Run full Playwright test suite |
| `npm run test:smoke` | Run `@smoke` tests |
| `npm run test:regression` | Run `@regression` tests |

---

## Live College Project Demonstration Script (8 Steps)

1. Open `http://localhost:5173` → **Test Case Generator**.
2. Enter the scenario: `"User logs in, selects a movie, chooses two seats E7 and E8, completes payment using a card and receives a booking confirmation."` → click **Generate Test Cases**, then **Generate & Validate Playwright Specs** (100% `tsc` + Playwright `--list` accuracy).
3. Go to **Test Execution** → run **Generated Specs Only** in Clean Mode → watch Playwright execute against the React SUT and pass.
4. Go to **Self-Healing Locators** → probe `#pay-btn` in Locator-Change Mode (or run Playwright with **Locator-Change Mode (v2)** checked) → watch Python FastAPI TF-IDF + Cosine similarity locate `[data-testid="pay-now"]` and log the ranked DOM candidate list.
5. Go to **Visual Seat Validation** → click **Capture / Reset Baseline**, then run with seats `E7, E8` and/or **Inject Seat Map Bugs** → inspect Baseline vs Current vs Pixel Diff PNG + DOM assertion pass/fail rows.
6. Go to **Test Execution** → enable **Bug-Injection Mode (8 Bugs)** + **Locator-Change Mode (v2)** and run Playwright → watch real defects fail.
7. Go to **Root-Cause Analysis** → click **Analyze Run Failures** → inspect categorized failures, root causes, suggested fixes, and browser/network telemetry.
8. Open **Overview** & **Reports & Analytics** → inspect real KPIs, all 6 Recharts visualizations, and download HTML / JSON / CSV reports.

---

## Production Deployment Architecture (GitHub + Vercel)

Vercel hosts static frontends and serverless functions; it does **not** run persistent Playwright Chromium browsers, Python scikit-learn microservices, or local SQLite storage in a single frontend deploy. Deploy each tier independently:

1. **Frontend (`Vercel`)**:
   - Connect GitHub repo to Vercel using root `vercel.json` (builds `frontend/dist`).
   - Set environment variables in Vercel Project Settings:
     - `VITE_API_BASE_URL=https://<your-backend-host>`
     - `VITE_SUT_URL=https://<your-sut-host>`
2. **Platform Backend + Playwright Worker (`backend/Dockerfile`)**:
   - Deploy on Render / Railway / Fly.io / VM with persistent volume mounted at `/app/backend/data` for SQLite `framework.db` and visual artifacts.
   - Set `CORS_ORIGIN=https://<your-vercel-domain>`, `SUT_URL`, `AI_SERVICE_URL`, and optional `GEMINI_API_KEY` / `OPENAI_API_KEY`.
3. **Python FastAPI ML Service (`ai-service/Dockerfile`)**:
   - Deploy independently on Render / Railway / Cloud Run exposing port `8100`.
4. **Demo Movie Booking SUT (`sut/Dockerfile`)**:
   - Deploy independently exposing port `3100` (with `/app/sut` persistence if keeping bookings).

---

## REST API Reference

- `GET /api/health` — Platform, SUT, FastAPI ML, and LLM provider status
- `POST /api/test-cases/generate` — Generate structured test cases from plain-English scenario
- `GET /api/test-cases` · `POST /api/test-cases` · `PUT /api/test-cases/:id` · `DELETE /api/test-cases/:id`
- `POST /api/test-cases/regenerate` · `POST /api/test-cases/compile`
- `GET /api/test-cases/export/json` · `GET /api/test-cases/export/csv`
- `POST /api/tests/run` · `GET /api/tests/runs` · `GET /api/tests/runs/:id`
- `POST /api/healing/analyze` · `GET /api/healing/history`
- `POST /api/visual/validate` · `GET /api/visual/results`
- `POST /api/rca/analyze` · `GET /api/rca/reports`
- `GET /api/dashboard/metrics`
- `GET /api/reports/export/html` · `GET /api/reports/export/json` · `GET /api/reports/export/csv`
- `GET /api/settings` · `PUT /api/settings` · `POST /api/settings/reset-history`
- `POST /api/sut/config` · `POST /api/sut/reset`
