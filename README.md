# ✨ VyaparVani
### Your Business. Your Voice. Your AI Workforce.

<p align="center">
  <strong>India's Voice-First AI Operating System for Every Small Business.</strong>
  <br/>
  Speak Naturally. Manage Intelligently. Grow Confidently.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/AI-Powered-7C3AED?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Voice-First-0891B2?style=for-the-badge" />
  <img src="https://img.shields.io/badge/AI_Agents-7-16A34A?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Language-Multilingual-F59E0B?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Offline-First-2563EB?style=for-the-badge" />
  <img src="https://img.shields.io/badge/License-MIT-64748B?style=for-the-badge" />
</p>

<p align="center">
  <a href="https://github.com/Mansi232323/VyaparVani">GitHub Repository</a> •
  <a href="https://mansi232323.github.io/VyaparVani/">Frontend Preview</a> •
  <a href="DEMO_SCRIPT.md">Demo Script</a> •
  <a href="PITCH_DECK_CONTENT.md">Pitch Deck</a>
</p>

---

## 🚀 01. The Vision

Small businesses don't need another complicated dashboard. They need an intelligent business partner that understands their language, remembers their operations, and helps them make better decisions.

**VyaparVani transforms everyday business conversations into actionable business operations.**

From recording sales and managing customer credit to monitoring stock, calculating profit, tracking expenses, and understanding business performance, everything begins with a simple voice command.

Instead of navigating endless menus, business owners can simply speak.

**One business. Seven AI agents. One intelligent operating system.**

### The Problem We Solve

| Traditional Business Management | VyaparVani |
|---|---|
| Manual sales recording | Voice-assisted sales entry |
| Paper-based Udhar registers | Digital customer credit ledger |
| Guesswork in inventory | Inventory intelligence and reorder predictions |
| Manual profit calculations | Automated financial calculations |
| Disconnected customer records | Customer intelligence |
| Complex software interfaces | Natural-language interaction |
| Internet-dependent workflows | Offline queuing and synchronization |

---

## 🎯 02. Product at a Glance

<p align="center">
  <img src="docs/screenshots/01-platform-overview.png" width="90%" alt="VyaparVani Platform Overview"/>
</p>

| Capability | Description |
|---|---|
| Voice-First Interface | Natural-language business commands |
| Multilingual Interaction | Hindi, Hinglish, English and regional-language support |
| AI Workforce | Seven specialized AI agents |
| Smart Billing | Cash, UPI, card and credit split payments |
| Udhar Intelligence | Credit balances, repayments and anomaly checks |
| Stock Intelligence | Inventory tracking and reorder predictions |
| Financial Intelligence | Profit, expenses and budget calculations |
| Customer Intelligence | Customer segmentation and reminder workflows |
| Business Copilot | Data-grounded business insights |
| Offline Reliability | Local queuing and idempotent synchronization |
| Multi-Business Support | Demo businesses and custom onboarding |

---

## 🧠 03. The Seven-Agent AI Workforce

VyaparVani is designed around seven specialized agents, each responsible for a different business function.

```mermaid
flowchart TB
    U(["Business Owner"])
    V["VANI VOICE AGENT<br/>Multilingual Understanding"]
    O["AI WORKFORCE ORCHESTRATOR"]

    U --> V
    V --> O

    O --> A1["01 · Sales Agent"]
    O --> A2["02 · Udhar Credit Agent"]
    O --> A3["03 · Stock Intelligence Agent"]
    O --> A4["04 · Finance Intelligence Agent"]
    O --> A5["05 · Customer Relationship Agent"]
    O --> A6["06 · Business Strategy Agent"]

    O --> A7["07 · Voice Agent Services"]

    A1 --> D[("Business Data")]
    A2 --> D
    A3 --> D
    A4 --> D
    A5 --> D
    A6 --> D
    A7 --> D

    D --> R["Business Insights & Actions"]

    style U fill:#172554,color:#fff
    style O fill:#6D28D9,color:#fff
    style D fill:#0F766E,color:#fff
    style R fill:#14532D,color:#fff
```

### Agent Responsibilities

| Agent | Intelligence | Responsibilities |
|---|---|---|
| 🎙️ Vani Voice Agent | Language Intelligence | Multilingual NLU, entity extraction and TTS |
| 💰 Vyapar Sales Agent | Transaction Intelligence | Billing, split payments and invoices |
| 📒 Udhar Credit Agent | Credit Intelligence | Customer ledgers, repayments and anomaly checks |
| 📦 Stock Intelligence Agent | Inventory Intelligence | Stock tracking and reorder prediction |
| 📊 Finance Intelligence Agent | Financial Intelligence | Profit calculations, expenses and budget checks |
| 🤝 Customer Relationship Agent | Customer Intelligence | Segmentation, WhatsApp reminders and supplier PO drafts |
| 🧠 Business Strategy Agent | Strategic Intelligence | Agent orchestration and data-grounded business Copilot |

**The objective:** Each agent focuses on a specialized business responsibility while contributing to one connected business intelligence ecosystem.

---

## 🎤 04. Voice-to-Action Intelligence Pipeline

Voice is not just an additional input method. It is the primary interaction model.

```mermaid
flowchart TD
    A(["Business Owner Speaks"])
    B["Voice Capture"]
    C["Speech Recognition<br/>Web Speech API"]
    D["Multilingual NLU"]
    E["Intent Detection"]
    F["Entity Extraction"]
    G["AI Agent Selection"]
    H["Business Rule Validation"]
    I{"Financial Write?"}
    J["Display Action Preview"]
    K{"User Confirms?"}
    L["Execute Transaction"]
    M["Update Business Records"]
    N["Generate Spoken Response"]
    X["Cancel / Edit Action"]

    A --> B --> C --> D --> E --> F --> G --> H --> I
    I -->|Yes| J --> K
    K -->|Yes| L
    K -->|No| X
    I -->|No| L
    L --> M --> N
    X --> N

    style A fill:#172554,color:#fff
    style G fill:#6D28D9,color:#fff
    style I fill:#D97706,color:#fff
    style K fill:#D97706,color:#fff
    style L fill:#047857,color:#fff
    style X fill:#991B1B,color:#fff
```

### Interaction Modes

- **Voice Mode:** Speak business commands naturally.
- **Text Mode:** Enter commands using the text interface.
- **Spoken Responses:** Receive spoken feedback through text-to-speech.
- **Confirmation Layer:** Review financial actions before saving.
- **Visual Feedback:** Follow voice activity through waveform visualization.

---

## 🏗️ 05. System Architecture

```mermaid
flowchart TB
    subgraph CLIENT["PRESENTATION LAYER"]
        UI["VyaparVani Web Application"]
        VC["Voice Interface"]
        TC["Text Command Interface"]
        DB["Business Dashboard"]
    end

    subgraph INTELLIGENCE["INTELLIGENCE LAYER"]
        NLU["Multilingual NLU"]
        ORCH["Agent Orchestration"]
        AGENTS["Seven Specialized Agents"]
        GEM["Optional Gemini Enhancement"]
    end

    subgraph SERVER["APPLICATION LAYER"]
        API["Express API"]
        AUTH["Authentication & Isolation"]
        RULES["Business Rules"]
        QUEUE["Offline Queue & Sync"]
    end

    subgraph DATA["DATA LAYER"]
        SQLITE[("SQLite Database")]
        LEDGER["Sales & Credit Records"]
        STOCK["Inventory Records"]
        FIN["Finance & Expenses"]
        CUSTOMER["Customer Records"]
    end

    UI --> VC
    UI --> TC
    UI --> DB

    VC --> NLU
    TC --> NLU
    NLU --> ORCH
    ORCH --> AGENTS
    ORCH -.-> GEM

    AGENTS --> API
    API --> AUTH
    AUTH --> RULES
    RULES --> QUEUE
    QUEUE --> SQLITE

    SQLITE --> LEDGER
    SQLITE --> STOCK
    SQLITE --> FIN
    SQLITE --> CUSTOMER

    style CLIENT fill:#172554,color:#fff
    style INTELLIGENCE fill:#4C1D95,color:#fff
    style SERVER fill:#164E63,color:#fff
    style DATA fill:#14532D,color:#fff
```

### Architecture Principles

1. Modular agent responsibilities.
2. Server-side business logic.
3. Persistent SQLite storage.
4. Transaction-safe business operations.
5. Offline-first queuing.
6. Idempotent synchronization.
7. Optional server-side Gemini enhancement.
8. Confirmation before financial writes.

---

## 💳 06. Smart Sales & Billing Workflow

```mermaid
flowchart TD
    A["New Customer Sale"]
    B["Add Products"]
    C["Calculate Total"]
    D["Select Payment Methods"]
    E["Cash / UPI / Card / Credit"]
    F["Validate Split Amounts"]
    G{"Amounts Valid?"}
    H["Review Invoice"]
    I{"Confirm Sale?"}
    J["Save Transaction"]
    K["Update Inventory"]
    L["Update Credit Ledger"]
    M["Generate Invoice"]
    N["Transaction Complete"]
    X["Edit Payment Details"]

    A --> B --> C --> D --> E --> F --> G
    G -->|No| X --> D
    G -->|Yes| H --> I
    I -->|Yes| J
    I -->|No| X
    J --> K
    J --> L
    J --> M
    K --> N
    L --> N
    M --> N

    style J fill:#047857,color:#fff
    style N fill:#14532D,color:#fff
```

**Key capabilities**

- Multiple payment methods in a single transaction.
- Cash, UPI, card and credit payment allocation.
- Split-payment validation.
- Invoice generation.
- Inventory and credit ledger updates.

---

## 📦 07. Inventory Intelligence

```mermaid
flowchart TD
    A["Inventory Records"]
    B["Sales History"]
    C["Stock Movement Analysis"]
    D["Calculate Sales Velocity"]
    E["Estimate Reorder Requirement"]
    F["Identify Low-Stock Products"]
    G["Generate Inventory Insights"]
    H["Reorder Recommendation"]
    I["Supplier PO Draft"]

    A --> C
    B --> C
    C --> D --> E --> F --> G
    G --> H --> I

    style D fill:#6D28D9,color:#fff
    style H fill:#047857,color:#fff
```

Inventory intelligence helps business owners understand:

- Current stock availability.
- Product movement.
- Sales velocity.
- Low-stock conditions.
- Reorder recommendations.
- Supplier purchase-order drafts.

---

## 💰 08. Udhar & Financial Intelligence

```mermaid
flowchart TB
    A["Business Transactions"]
    B["Credit Sales"]
    C["Customer Repayments"]
    D["Expense Records"]

    B --> E["Customer Credit Ledger"]
    C --> E
    E --> F["Outstanding Balance"]
    E --> G["Repayment History"]
    E --> H["Anomaly Checks"]

    A --> I["Financial Intelligence"]
    D --> I
    I --> J["Revenue & Expense Analysis"]
    J --> K["Profit Calculation"]
    K --> L["Budget Checks"]
    L --> M["Business Insights"]

    style E fill:#155E75,color:#fff
    style I fill:#6D28D9,color:#fff
    style M fill:#14532D,color:#fff
```

**Financial Intelligence**

- Track business expenses.
- Calculate profit using transaction and expense records.
- Monitor customer outstanding balances.
- Analyze repayment activity.
- Perform budget checks.
- Surface actionable business insights.

---

## 🔄 09. Offline-First Synchronization

Business operations should remain resilient even when internet connectivity is unreliable.

```mermaid
flowchart TD
    A["User Creates Business Entry"]
    B{"Internet Available?"}
    C["Send to Server"]
    D["Queue Locally"]
    E["Connectivity Restored"]
    F["Process Queued Entries"]
    G["Idempotency Validation"]
    H{"Already Processed?"}
    I["Execute Transaction"]
    J["Mark as Synchronized"]
    K["Skip Duplicate"]
    L["Update Sync Status"]

    A --> B
    B -->|Yes| C
    B -->|No| D
    D --> E --> F --> G --> H
    C --> G
    H -->|No| I --> J --> L
    H -->|Yes| K --> L

    style D fill:#B45309,color:#fff
    style G fill:#6D28D9,color:#fff
    style J fill:#047857,color:#fff
```

### Reliability Features

- Offline queuing for supported sales, Udhar entries and expenses.
- Synchronization when connectivity returns.
- Idempotency checks to prevent duplicate processing.
- Persistent database storage.
- Transaction-oriented business rules.

---

## 🏪 10. Multi-Business Intelligence

VyaparVani includes three pre-seeded demo businesses to demonstrate different operational environments.

| Demo Business | Business Category | Example Operations |
|---|---|---|
| Sharma Kirana & General Store | Retail | Sales, stock and Udhar |
| KalaKriti Ethnic Boutique | Fashion | Product sales and customer management |
| Annapurna Spice Kitchen | Food Business | Sales, expenses and inventory |

Custom business onboarding is also supported.

---

## 🖼️ 11. Application Gallery — 20 Screenshots

A visual walkthrough of the VyaparVani ecosystem.

> Upload your screenshots to `docs/screenshots/` using the filenames below. The gallery will automatically display them after the files are committed to GitHub.

### 01 — Product Experience

| 01 · Platform Overview | 02 · Landing Page |
|---|---|
| <img src="docs/screenshots/01-platform-overview.png" width="100%" alt="Platform Overview"/> | <img src="docs/screenshots/02-landing-page.png" width="100%" alt="Landing Page"/> |

| 03 · Authentication | 04 · Business Onboarding |
|---|---|
| <img src="docs/screenshots/03-authentication.png" width="100%" alt="Authentication"/> | <img src="docs/screenshots/04-business-onboarding.png" width="100%" alt="Business Onboarding"/> |

### 02 — Voice & AI Workforce

| 05 · Main Dashboard | 06 · Voice Assistant |
|---|---|
| <img src="docs/screenshots/05-dashboard.png" width="100%" alt="Dashboard"/> | <img src="docs/screenshots/06-voice-assistant.png" width="100%" alt="Voice Assistant"/> |

| 07 · AI Workforce | 08 · Business Copilot |
|---|---|
| <img src="docs/screenshots/07-ai-workforce.png" width="100%" alt="AI Workforce"/> | <img src="docs/screenshots/08-business-copilot.png" width="100%" alt="Business Copilot"/> |

### 03 — Sales & Customer Management

| 09 · Sales Management | 10 · Billing & Invoices |
|---|---|
| <img src="docs/screenshots/09-sales-management.png" width="100%" alt="Sales Management"/> | <img src="docs/screenshots/10-billing-invoices.png" width="100%" alt="Billing and Invoices"/> |

| 11 · Udhar Management | 12 · Customer Intelligence |
|---|---|
| <img src="docs/screenshots/11-udhar-management.png" width="100%" alt="Udhar Management"/> | <img src="docs/screenshots/12-customer-intelligence.png" width="100%" alt="Customer Intelligence"/> |

### 04 — Inventory & Financial Intelligence

| 13 · Inventory Dashboard | 14 · Stock Intelligence |
|---|---|
| <img src="docs/screenshots/13-inventory-dashboard.png" width="100%" alt="Inventory Dashboard"/> | <img src="docs/screenshots/14-stock-intelligence.png" width="100%" alt="Stock Intelligence"/> |

| 15 · Financial Dashboard | 16 · Expense Management |
|---|---|
| <img src="docs/screenshots/15-financial-dashboard.png" width="100%" alt="Financial Dashboard"/> | <img src="docs/screenshots/16-expense-management.png" width="100%" alt="Expense Management"/> |

### 05 — Advanced Business Experience

| 17 · Business Analytics | 18 · Offline Synchronization |
|---|---|
| <img src="docs/screenshots/17-business-analytics.png" width="100%" alt="Business Analytics"/> | <img src="docs/screenshots/18-offline-synchronization.png" width="100%" alt="Offline Synchronization"/> |

| 19 · Multi-Business Workspace | 20 · Complete Product Experience |
|---|---|
| <img src="docs/screenshots/19-multi-business-workspace.png" width="100%" alt="Multi Business Workspace"/> | <img src="docs/screenshots/20-product-experience.png" width="100%" alt="Complete Product Experience"/> |

---

## ⚙️ 12. Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Node.js, Express, TypeScript |
| Database | SQLite |
| Voice Recognition | Web Speech API |
| Speech Output | Text-to-Speech |
| AI Intelligence | Deterministic Local NLU, Optional Gemini API |
| Testing | Automated Business Logic & Integration Tests |
| Deployment | Render, Docker, Railway and compatible Node.js hosts |

---

## 🛠️ 13. Getting Started

### Prerequisites

- Node.js and npm
- Git
- Modern browser with Web Speech API support for voice features

### Clone the Repository

```bash
git clone https://github.com/Mansi232323/VyaparVani.git
cd VyaparVani
```

### Install Dependencies

```bash
npm install
```

### Start Development Server

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

Select **Enter Live Demo Workspace** to explore the application.

### Environment Configuration

VyaparVani supports zero-key startup using deterministic local NLU and SQL tools.

For optional Gemini enhancement, configure the environment variable:

```env
GEMINI_API_KEY=your_api_key_here
```

Refer to `.env.example` for the configuration template.

### Run with Docker

```bash
docker compose up --build
```

### Run Tests

```bash
npm test
```

The test suite covers:

- Business rules.
- Split payment validation.
- Credit balance calculations.
- Inventory reorder calculations.
- Multilingual voice intent parsing.
- UPI and feedback utilities.
- Authentication isolation.
- Offline synchronization idempotency.

---

## 🚀 14. Deployment

VyaparVani uses an Express backend and SQLite persistence. Therefore, static-only GitHub Pages hosting cannot provide the complete backend functionality.

### Recommended Deployment

**Render**

1. Connect your GitHub repository.
2. Select the `main` branch.
3. Set the root directory to `.`.
4. Build command: `npm install && npm run build`.
5. Start command: `npm start`.
6. Configure optional environment variables.

The repository includes `render.yaml` for deployment configuration.

Other compatible deployment options include Railway, Koyeb, DigitalOcean and Docker-compatible hosting.

---

## 🛡️ 15. Data Safety & Reliability

VyaparVani is designed with business-data integrity as a core engineering principle.

| Principle | Implementation |
|---|---|
| Financial Confirmation | Confirm-before-save workflow |
| Transaction Validation | Business rule validation |
| Duplicate Prevention | Idempotent synchronization |
| Data Persistence | SQLite storage |
| Business Isolation | Authentication isolation testing |
| Offline Reliability | Local operation queuing |
| Optional AI | Zero-key deterministic fallback |

---

## 🗺️ 16. Product Roadmap

The following are potential future directions, not claims of already implemented functionality.

- [ ] Expanded regional-language coverage.
- [ ] Advanced business forecasting.
- [ ] More sophisticated demand prediction.
- [ ] Expanded supplier intelligence.
- [ ] Advanced business benchmarking.
- [ ] Additional communication integrations.
- [ ] Enhanced analytics and reporting.
- [ ] More extensive automated testing.

---

## 🤝 17. Contributing

Contributions, suggestions, feature requests and bug reports are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Implement your changes.
4. Run the relevant tests.
5. Submit a pull request.

---

## 👩‍💻 18. Project Creator

**Mansi Kushwaha**

Creator and Developer of VyaparVani.

Built around a simple belief:

**Technology should adapt to people, not force people to adapt to technology.**

VyaparVani aims to make intelligent business management more accessible, conversational and practical for India's small-business ecosystem.

---

## 📜 19. License

This project is distributed under the MIT License. See [LICENSE](LICENSE) for details.

---

<p align="center">
  <h2 align="center">VyaparVani</h2>
  <h3 align="center">Your Business. Your Voice. Your AI Workforce.</h3>
  <p align="center">Speak. Manage. Understand. Grow.</p>
  <p align="center">
    <a href="https://github.com/Mansi232323/VyaparVani">Explore the Repository</a>
  </p>
</p>

</p>
