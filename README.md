# VyaparVani — Your Business. Your Voice. Your AI Workforce.

> India's Voice-First AI Operating System for Every Small Business.

VyaparVani enables kirana stores, boutiques, restaurants, wholesalers, medical/general retailers, and service businesses to run their daily operations by speaking naturally in Hindi, Hinglish, English, or regional languages—powered by seven specialized AI agents, atomic SQLite transactions, offline queuing, and confirm-before-save financial safety.

## Key Capabilities

- **Voice as the Operating System**: Real-time Web Speech API capture, acoustic waveform visualization, spoken TTS responses, text command fallback, and mandatory user confirmation before financial writes.
- **7 Specialized AI Agents**:
  1. `Vani Voice Agent` (Multilingual NLU, entity extraction, TTS)
  2. `Vyapar Sales Agent` (Split Cash/UPI/Card/Credit billing, invoices)
  3. `Udhar Credit Agent` (Customer credit ledger, repayments, anomaly checks)
  4. `Stock Intelligence Agent` (Inventory tracking, velocity-based reorder prediction)
  5. `Finance Intelligence Agent` (Profit calculation, expenses, budget checks)
  6. `Customer Relationship Agent` (Segmentation, WhatsApp reminders & supplier PO drafts)
  7. `Business Strategy Agent` (Multi-agent orchestration & data-grounded Copilot)
- **Multi-Business Intelligence**: Pre-seeded Demo Mode with **Sharma Kirana & General Store**, **KalaKriti Ethnic Boutique**, and **Annapurna Spice Kitchen**, plus custom business onboarding.
- **Offline-First Reliability**: Queue sales, udhaar entries, and expenses when offline and synchronize idempotently without duplicates when connectivity returns.
- **Zero-Key Startup**: Runs immediately without any `.env` file or `GEMINI_API_KEY` via deterministic local NLU + SQL tools. Setting `GEMINI_API_KEY` unlocks `gemini-4-hydrogen` server-side NLU enhancement.

## Quick Start (Local)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Click **Enter Live Demo Workspace** to explore immediately.

## Run with Docker Compose

```bash
docker compose up --build
```

App loads at `http://localhost:3000` with persistent SQLite storage in the `vyaparvani_data` volume.

## Run Tests

```bash
npm test
```

Covers pure business rules, split payment validation, credit balance math, inventory reorder calculations, multilingual voice intent parsing, UPI/feedback utilities, auth isolation, and offline sync idempotency.

## Upload to GitHub (`main` branch, root `/`) & Deploy

> Note: Because VyaparVani runs an Express API (`server.ts`) and SQLite database (`data/vyaparvani.db`), static-only **GitHub Pages** ("Deploy from a branch -> `main` -> `/(root)`") cannot run the backend API. Deploy the `main` branch root on any Node.js or Docker host:

1. **Push root files to `main`**:
   ```bash
   git init -b main
   git add .
   git commit -m "Initial VyaparVani release"
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
2. **Deploy from Branch `main` & Root `/`**:
   - **Render** (uses `render.yaml` at root): Connect repo -> Branch `main` -> Root Directory `.` -> Build `npm install && npm run build` -> Start `npm start`.
   - **Railway / Koyeb / DigitalOcean / Cloud Run**: Connect repo (`main` branch, root `/`) -> either use `Dockerfile` or build `npm install && npm run build` and start `npm start` on port `3000`.
   - Set optional `GEMINI_API_KEY` in environment variables if you want server-side Gemini NLU enhancement (or leave unset for zero-key deterministic AI).

