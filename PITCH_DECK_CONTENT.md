# VyaparVani — 12-Slide Pitch Deck Content

## Slide 1: VyaparVani
**Your Business. Your Voice. Your AI Workforce.**
India's Voice-First AI Operating System for Small Businesses.

## Slide 2: The Problem
- Over 63 million Indian MSMEs rely on paper khata books, fragmented UPI screenshots, and manual stock checks.
- Traditional ERP and accounting software requires keyboard-heavy English data entry that fails at busy retail counters.
- Delayed credit tracking and stockouts quietly erode working capital.

## Slide 3: Target Market (Estimated Potential)
- **Primary Segment (Estimated Addressable Potential)**: Kirana stores, boutiques, restaurants/cafes, medical/electronics shops, wholesalers, and local service providers across Tier 1–3 India.
- Designed around real daily workflows: udhaar credit ledgers, split Cash+UPI payments, fast-moving dairy/staple reorders, and WhatsApp communication.
- *(Note: Figures represent estimated market scope rather than claimed user adoption.)*

## Slide 4: The Product Solution
- One unified operating system where voice replaces manual form entry.
- Speak naturally in Hindi, Hinglish, English, or regional languages to record bills, manage udhaar, inspect stock, and ask executive business questions.

## Slide 5: Why Voice-First
- Faster than typing during peak customer queues.
- Accessible across varying digital literacy levels and regional language preferences.
- Built with **Confirm-Before-Save** safety so speech never commits unverified financial entries.

## Slide 6: 20 Integrated Business Capabilities
Universal Voice Assistant · Smart Sales & Billing · Udhaar Credit Ledger · Customer Intelligence · Inventory Management · Smart Reorder Prediction · Split Cash/UPI/Card Reconciliation · Expense Tracking · AI Business Analytics · Printable GST Invoices · Supplier Management · WhatsApp Click-to-Chat Assistant · Multi-Business Modes · Restaurant KOT Mode · Boutique Alteration Mode · CSV BI Reports · Offline-First Queue · 12-Language Adapters · Security & Audit Logs · AI Business Copilot.

## Slide 7: Seven Specialized AI Agents
1. **Vani Voice Agent** — Multilingual NLU & TTS.
2. **Vyapar Sales Agent** — Billing & split payment verification.
3. **Udhar Credit Agent** — Credit limits, balances & overdue alerts.
4. **Stock Intelligence Agent** — Sales velocity & reorder quantities.
5. **Finance Intelligence Agent** — Profit, expenses & budget verification.
6. **Customer Relationship Agent** — Segmentation & WhatsApp drafts.
7. **Business Strategy Agent** — Multi-agent coordination & Copilot Q&A.

## Slide 8: Technical Architecture
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Recharts, Web Speech API + MediaDevices audio visualizer.
- **Backend**: Express REST API, SQLite (`node:sqlite` WAL mode) with atomic transactions & idempotency keys.
- **AI Layer**: Server-side `@google/genai` (`gemini-4-hydrogen`) with automatic zero-key deterministic NLU + SQL fallback.

## Slide 9: Business Model (Proposed)
- Freemium core khata, billing, and deterministic voice workflows.
- Pro SaaS tier for multi-branch analytics, cloud backup, and high-volume Gemini AI reasoning.
- Ecosystem services: GST filing exports and supplier procurement workflows.

## Slide 10: Launch & Distribution Strategy
- Bottom-up adoption via local merchant associations, regional language demo kits, and WhatsApp shareable invoices.
- Instant 3-minute self-serve onboarding tailored by business mode (Kirana, Boutique, Restaurant).

## Slide 11: Dependencies, Risks & Mitigations
- **Connectivity Risk**: Mitigated via Offline-First local queue with idempotent sync keys.
- **Speech Accent / Noise Risk**: Mitigated via editable transcript + text fallback + mandatory confirmation cards.
- **AI Hallucination Risk**: Mitigated by grounding all numbers in direct SQL queries and strict schema validation.

## Slide 12: Impact & Roadmap
- Empowers neighborhood merchants with enterprise-grade intelligence without changing how they naturally communicate.
- Next milestones: barcode/OCR bill scanning, automated GST GSTR-1 export bundles, and multi-staff mobile sync.
