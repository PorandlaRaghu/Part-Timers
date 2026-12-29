# Part-Timers

AI-powered multi-service delivery & part-time job platform supporting **Bike, Auto, Car, Food Delivery, Quick Commerce, Grocery Delivery, Parcel Delivery, and Local Delivery** across **three isolated portals** (Customer, Worker/Partner, and Admin Command Center).

> **Note:** Everything lives inside `workon_ai/`. The surrounding root directory (`AI_fraud_Detection/`) is a separate project and is untouched.

---

## Architecture & Portals

| Portal | Route | Role | Key Features |
| --- | --- | --- | --- |
| **Customer Portal** | `/customer/*` | `customer` | 8 services, ride booking & live tracking, food/quick/grocery/parcel ordering, cart + coupons, wallet, demo insurance, SOS, multilingual AI assistant (NO admin links) |
| **Worker / Partner Portal** | `/worker/*` | `worker` | KYC onboarding & multi-service toggle, Online/Offline switch, prominent top **30s incoming booking offer popup**, step-by-step OTP completion workflow, daily incentive slabs (`5-9 / 10=₹200 / 15=₹350 / 20=₹500`), weekend multipliers (`Fri 1.2x / Sat 1.5x / Sun 1.5x`), payouts, AI assistant |
| **Admin Command Center** | `http://127.0.0.1:5174` (`admin_portal/`) | `admin` | Completely separate standalone app & login; KPI dashboard, Recharts analytics, live map monitoring, customer/worker/KYC verification, pricing, restaurants/products, incentives, insurance/SOS accident reports, payments/refunds, complaints/reviews, AI provider settings & token usage monitoring |

---

## Folder Structure

```text
workon_ai/
├── backend/
│   ├── app/
│   │   ├── api/            # auth, customer, worker, bookings, catalog, payments, insurance, notifications, maps, admin, ai_routes
│   │   ├── core/           # config, security (PBKDF2 + PyJWT + RBAC + OTP), rate_limit
│   │   ├── db/             # database (PostgreSQL + SQLite fallback), models (29 tables), seed
│   │   ├── ws/             # WebSocket manager (tracking, worker, customer, admin/live)
│   │   └── main.py         # FastAPI app entrypoint
│   ├── ai/                 # Dual-provider AI engine (Gemini + OpenAI + local sandbox)
│   ├── tests/              # pytest suite (test_workon.py)
│   ├── database_schema.sql # Normalized PostgreSQL DDL (27 core + 2 AI tables)
│   ├── requirements.txt
│   ├── .env.example
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── components/     # UI, LiveMap, AIAssistantPanel, EmergencySOSModal, ThemeToggle, ServiceIcon
│   │   ├── lib/            # api, auth, ws, theme
│   │   ├── pages/
│   │   │   ├── customer/   # Customer Portal
│   │   │   ├── worker/     # Worker / Partner Portal
│   │   │   └── admin/      # Independent Admin Command Center
│   │   ├── types/
│   │   └── App.tsx
│   ├── package.json
│   ├── vite.config.ts
│   ├── vercel.json
│   └── .env.example
├── admin_portal/       # Standalone Admin Command Center app (port 5174)
│   ├── index.html
│   ├── main.tsx
│   ├── package.json
│   ├── vite.config.ts
│   └── vercel.json
├── docker-compose.yml
├── render.yaml
└── README.md
```

---

## Dual-Provider AI Engine (Gemini + OpenAI + Sandbox)

Part-Timers integrates **both Google Gemini and OpenAI** behind a unified router (`backend/ai/ai_router.py`):

- Supports **English, Telugu / Tenglish, and Hindi / Hinglish** (plus Tamil/Kannada markers) with voice input, TTS playback, and image analysis.
- **Tool Calling Guardrails**: read tools query SQLAlchemy safely with RBAC enforcement; mutating actions (`create_booking_draft` → `confirm_customer_booking`) require explicit `confirmed=true` user confirmation.
- **Automatic Fallback**: if the default provider fails or is missing an API key, the router switches to the fallback provider, and finally to the clearly labeled **local intelligent sandbox** (`mode: "sandbox"`).
- **Zero Key Leakage**: `/api/ai/admin/settings` only exposes `has_key: bool` metadata — never raw API keys.
- All requests, token estimates, latency, and errors are logged to `ai_usage_logs`.

---

## Sandbox vs. Live API Keys Checklist

Every external integration works out-of-the-box in clearly labeled **sandbox mode**. Set these in `backend/.env` to enable live providers:

- [ ] `DATABASE_URL` — PostgreSQL URL (falls back automatically to SQLite `workon_dev.db`)
- [ ] `SECRET_KEY` — Strong random JWT signing key for production
- [ ] `GEMINI_API_KEY` — Google Gemini API key (`GEMINI_MODEL=gemini-2.0-flash`)
- [ ] `OPENAI_API_KEY` — OpenAI API key (`OPENAI_MODEL=gpt-4o-mini`)
- [ ] `GOOGLE_MAPS_API_KEY` — Live directions & ETA (falls back to deterministic Hyderabad haversine sandbox routes)
- [ ] `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` — Live Razorpay checkout (falls back to sandbox order/verify)
- [ ] `OTP_SANDBOX_MODE=false` — Disable sandbox OTP hints once an SMS provider is wired

---

## Demo Accounts (Clearly Labeled Seed Data)

Seeded automatically on startup into `workon_dev.db` (or PostgreSQL):

| Role | Email | Mobile | Password | Notes |
| --- | --- | --- | --- | --- |
| **Admin** | `admin@workon.ai` | `9000000001` | `Admin@12345` | Independent login at `http://127.0.0.1:5174/login` |
| **Customer** | `rahul@workon.ai` | `9876543210` | `Customer@123` | ₹1,250 demo wallet, Hyderabad |
| **Worker (Approved)** | `ravi@workon.ai` | `9123456780` | `Worker@123` | Multi-service, online, 6 orders today |
| **Worker (Pending KYC)** | `suresh@workon.ai` | `9123456781` | `Worker@123` | Blocked from going online until approved |

> Sandbox OTP: use the OTP returned by `/send-otp` or `123456`.

---

## Local Development

### 1. Backend (FastAPI)

```bash
cd workon_ai/backend
python -m pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

- Health check: `http://localhost:8000/api/health`
- Interactive OpenAPI docs: `http://localhost:8000/docs`
- Run tests:

```bash
python -m pytest workon_ai/backend/tests/test_workon.py -v
```

### 2. Frontend (React + Vite + TypeScript)

```bash
cd workon_ai/frontend
npm install
npm run dev
```

- Customer Portal: `http://127.0.0.1:5173/customer`
- Worker Portal: `http://127.0.0.1:5173/worker`
- Standalone Admin Portal (`workon_ai/admin_portal`): `http://127.0.0.1:5174` (login at `/login`)

```bash
cd workon_ai/admin_portal
npm run dev
```

### 3. Docker Compose (PostgreSQL + Redis + Backend + Frontend)

```bash
cd workon_ai
docker compose up --build
```

---

## Cloud Deployment

### Backend on Render
1. Push `workon_ai/` to your Git repository.
2. Create a **Blueprint** in Render pointing to `workon_ai/render.yaml`.
3. Render provisions `workon-postgres` and `workon-ai-backend` automatically.
4. Set `CORS_ORIGINS` (your Vercel URL) and any optional live API keys (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_MAPS_API_KEY`, `RAZORPAY_*`) in the Render dashboard.

### Frontend on Vercel
1. Import the repository in Vercel with **Root Directory** set to `workon_ai/frontend`.
2. `vercel.json` handles SPA rewrites for `/customer/*`, `/worker/*`, and `/admin/*`.
3. Configure environment variables:
   - `VITE_API_BASE_URL=https://<your-render-backend>.onrender.com`
   - `VITE_WS_BASE_URL=wss://<your-render-backend>.onrender.com`
4. Deploy.
