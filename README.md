# 🌿 Carbon Footprint Awareness App

A full-stack weekly carbon footprint tracker with AI-powered activity logging, OCR receipt scanning, and a gamified forest visualization.

---

## ✨ Features

| Feature | Details |
|---|---|
| **Smart Logging** | Log activities via natural language, manual form, or receipt image scan |
| **AI Estimation** | Gemini 3.1 Flash Lite estimates CO₂e for unknown items and caches them |
| **OCR Receipts** | Upload a grocery receipt image — Gemini Vision extracts all line items |
| **Weekly Cycle** | Budget resets every ISO week (Mon–Sun); carry-over debt rolls forward |
| **Forest View** | Earn a tree for a green week, a stump for a bad one |
| **Past Reports** | View a settled weekly eco-report with AI-generated personalized tips |

---

## 🛠 Tech Stack

**Backend:** Node.js · Express · MongoDB (Mongoose) · `@google/generative-ai`  
**Frontend:** React · Vite · Tailwind CSS · React Query · Framer Motion  
**AI:** Gemini 3.1 Flash Lite (text NLP + vision OCR + eco-tips)

---

## 🚀 Getting Started

### Prerequisites
- Node.js ≥ 18
- A MongoDB Atlas cluster (free tier works)
- A Google AI Studio API key (free tier — no billing needed)

### 1. Clone and install

```bash
git clone https://github.com/your-username/carbon-footprint-app.git
cd carbon-footprint-app

# Install backend deps
cd backend && npm install

# Install frontend deps
cd ../frontend && npm install
```

### 2. Configure environment

Copy the example env file and fill in your secrets:

```bash
cp backend/.env.example backend/.env
```

| Variable | Description |
|---|---|
| `MONGODB_URI` | Your MongoDB Atlas connection string |
| `JWT_SECRET` | A long random secret for signing JWTs |
| `GEMINI_API_KEY` | Your Google AI Studio API key |
| `PORT` | Backend port (default: `5000`) |

### 3. Seed emission factors

```bash
cd backend
node seed/seedEmissionFactors.js
```

### 4. Run locally

```bash
# Terminal 1 — Backend
cd backend && npm run dev

# Terminal 2 — Frontend
cd frontend && npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## 📁 Project Structure

```
carbon-footprint-app/
├── backend/
│   ├── config/          # In-memory emission factor cache
│   ├── engine/          # Settlement, calculation, AI estimation engines
│   ├── llm/             # Gemini client (NLP, OCR, eco-tips)
│   ├── middleware/       # Auth, validation, error handling
│   ├── models/          # Mongoose schemas (User, Activity, WeeklyRecord, EmissionFactor)
│   ├── nlp/             # Local regex/alias matcher (zero API calls for known items)
│   ├── routes/          # Express routers
│   ├── seed/            # Emission factor seed data
│   └── utils/           # Date utilities, AppError
└── frontend/
    ├── src/
    │   ├── components/  # BalanceGauge, TreeGrid, LogActivityModal
    │   ├── pages/       # Dashboard, ForestProfile, Onboarding, WrappedReport
    │   └── context/     # Auth context
```

---

## 🧠 Architecture Highlights

- **Local-first matching:** The NLP engine tries a local regex/alias lookup before making any Gemini API call, saving quota.
- **LLM-as-cache:** Unknown items are estimated by Gemini *once*, then stored in MongoDB and the in-memory cache — subsequent requests are instant and free.
- **Dynamic categories:** The `EmissionFactor` model uses a flexible `category` enum. Adding new categories (e.g., `fashion`, `electronics`) requires only a schema change, no engine rewrites.
- **Idempotent weekly cycle:** Settlement is triggered lazily on the first API call of a new week — no cron job needed.

---

## 📜 License

MIT
