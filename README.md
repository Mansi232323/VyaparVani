# ✦ VYAPARVANI
### Your Business. Your Voice. Your AI Workforce.

<p align="center">
  <strong>India's Voice-First AI Operating System for Every Small Business.</strong>
  <br/>
  Speak Naturally. Manage Intelligently. Grow Confidently.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/AI-Powered-7C3AED?style=for-the-badge"/>
  <img src="https://img.shields.io/badge/Voice-First-0891B2?style=for-the-badge"/>
  <img src="https://img.shields.io/badge/AI_Agents-7-16A34A?style=for-the-badge"/>
  <img src="https://img.shields.io/badge/Multilingual-Enabled-F59E0B?style=for-the-badge"/>
  <img src="https://img.shields.io/badge/Offline-First-2563EB?style=for-the-badge"/>
  <img src="https://img.shields.io/badge/License-MIT-64748B?style=for-the-badge"/>
</p>

<p align="center">
  <a href="https://github.com/Mansi232323/VyaparVani">Repository</a> •
  <a href="https://mansi232323.github.io/VyaparVani/">Live Preview</a> •
  <a href="DEMO_SCRIPT.md">Demo Script</a> •
  <a href="PITCH_DECK_CONTENT.md">Pitch Deck</a>
</p>

---

## ✦ 01. THE VISION

**Small businesses deserve technology that understands them.**

Running a business shouldn't require navigating complicated software, maintaining endless spreadsheets, or manually recording every transaction.

VyaparVani reimagines business management through natural conversation.

It transforms everyday voice and text commands into intelligent business operations through seven specialized AI agents, connected business intelligence, transaction-safe workflows, and offline-first capabilities.

From recording a sale to tracking customer credit, monitoring inventory, calculating profit, managing expenses, and understanding business performance — everything comes together in one intelligent workspace.

**One Business. Seven AI Agents. One Intelligent Ecosystem.**

### The Problem → The Transformation

| Traditional Operations | VyaparVani Intelligence |
|---|---|
| Manual sales registers | Smart sales management |
| Paper-based Udhar records | Digital credit intelligence |
| Guesswork in stock management | Inventory intelligence |
| Manual profit calculations | Financial intelligence |
| Disconnected customer records | Customer intelligence |
| Complex software navigation | Voice-first interaction |
| Internet-dependent operations | Offline-first queuing |

---

## ✦ 02. PRODUCT OVERVIEW

<p align="center">
  <img src="docs/screenshots/01-platform-overview.png" width="90%" alt="VyaparVani Platform Overview"/>
</p>

### Core Capabilities

| Module | Capabilities |
|---|---|
| Voice Intelligence | Speech recognition, multilingual NLU, voice responses |
| AI Workforce | Seven specialized AI agents |
| Smart Billing | Split payments, invoices and sales recording |
| Udhar Management | Credit ledger, repayments and anomaly checks |
| Stock Intelligence | Inventory tracking and reorder predictions |
| Finance Intelligence | Profit calculations, expenses and budget checks |
| Customer Intelligence | Segmentation, reminders and supplier PO drafts |
| Business Copilot | Multi-agent orchestration and business insights |
| Offline Engine | Local queuing and idempotent synchronization |
| Business Onboarding | Multiple business profiles and custom onboarding |

---

## ✦ 03. THE VYAPARVANI AI WORKFORCE

### One Central Intelligence. Seven Specialized Agents.

VyaparVani acts as the central business intelligence ecosystem, connecting seven specialized agents that work across different operational domains.

```mermaid
flowchart LR
    subgraph INPUT["VOICE INTELLIGENCE"]
        direction TB
        A["01 · Vani Voice Agent"]
        B["02 · Vyapar Sales Agent"]
        C["03 · Udhar Credit Agent"]
    end

    CORE(["✦ VYAPARVANI<br/>Your Business. Your Voice.<br/>Your AI Workforce."])

    subgraph BUSINESS["BUSINESS INTELLIGENCE"]
        direction TB
        D["04 · Stock Intelligence"]
        E["05 · Finance Intelligence"]
        F["06 · Customer Relations"]
        G["07 · Business Strategy"]
    end

    A <--> CORE
    B <--> CORE
    C <--> CORE
    CORE <--> D
    CORE <--> E
    CORE <--> F
    CORE <--> G

    style CORE fill:#5B21B6,stroke:#C4B5FD,stroke-width:4px,color:#FFFFFF
    style INPUT fill:#111827,stroke:#475569,color:#E2E8F0
    style BUSINESS fill:#111827,stroke:#475569,color:#E2E8F0
    style A fill:#164E63,color:#FFFFFF,stroke:#22D3EE
    style B fill:#164E63,color:#FFFFFF,stroke:#22D3EE
    style C fill:#164E63,color:#FFFFFF,stroke:#22D3EE
    style D fill:#134E4A,color:#FFFFFF,stroke:#2DD4BF
    style E fill:#134E4A,color:#FFFFFF,stroke:#2DD4BF
    style F fill:#134E4A,color:#FFFFFF,stroke:#2DD4BF
    style G fill:#134E4A,color:#FFFFFF,stroke:#2DD4BF
```

### Meet the Seven Agents

| Agent | Intelligence Domain | Responsibilities |
|---|---|---|
| 🎙️ Vani Voice Agent | Language Intelligence | Multilingual NLU, entity extraction and TTS |
| 💰 Vyapar Sales Agent | Sales Intelligence | Billing, split payments and invoices |
| 📒 Udhar Credit Agent | Credit Intelligence | Customer ledgers, repayments and anomaly checks |
| 📦 Stock Intelligence Agent | Inventory Intelligence | Stock tracking and reorder predictions |
| 📊 Finance Intelligence Agent | Financial Intelligence | Profit calculations, expenses and budget checks |
| 🤝 Customer Relationship Agent | Customer Intelligence | Segmentation, WhatsApp reminders and supplier PO drafts |
| 🧠 Business Strategy Agent | Strategic Intelligence | Multi-agent orchestration and data-grounded Copilot |

### Agent Design Philosophy

- Specialized responsibilities.
- Shared business context.
- Validated business operations.
- Connected intelligence.
- Action-oriented responses.

---

## ✦ 04. VOICE-TO-ACTION INTELLIGENCE

### Speak. Understand. Execute.

Voice is the primary interaction model of VyaparVani.

Business owners can communicate naturally in Hindi, Hinglish, English, or supported regional languages, with text command fallback.

```mermaid
flowchart TB
    A(["BUSINESS OWNER"])
    B["VOICE / TEXT"]
    C["SPEECH RECOGNITION"]
    D["MULTILINGUAL NLU"]

    CORE(["✦ VYAPARVANI<br/>Your Business. Your Voice.<br/>Your AI Workforce."])

    E["INTENT DETECTION"]
    F["ENTITY EXTRACTION"]
    G["AGENT ROUTING"]
    H["RULE VALIDATION"]
    I{"CONFIRMATION"}
    J["SECURE EXECUTION"]
    K["BUSINESS RESPONSE"]

    A --> B --> C --> D --> CORE
    CORE --> E --> F --> G --> H --> I
    I -->|APPROVED| J --> K
    I -->|REVISE| B

    style CORE fill:#5B21B6,stroke:#C4B5FD,stroke-width:4px,color:#FFFFFF
    style I fill:#92400E,color:#FFFFFF
    style J fill:#065F46,color:#FFFFFF
    style K fill:#134E4A,color:#FFFFFF
```

### Interaction Experience

- **Voice Mode:** Natural spoken business commands.
- **Text Mode:** Manual command entry.
- **Speech Recognition:** Web Speech API.
- **Language Intelligence:** Intent and entity extraction.
- **Voice Responses:** Text-to-speech feedback.
- **Visual Feedback:** Acoustic waveform visualization.
- **Financial Safety:** Confirmation before financial writes.

---

## ✦ 05. SYSTEM ARCHITECTURE

### A Connected Business Intelligence Ecosystem

```mermaid
flowchart TB
    subgraph EXPERIENCE["01 · EXPERIENCE LAYER"]
        A["React Web Interface"]
        B["Voice Interface"]
        C["Text Interface"]
        D["Business Dashboard"]
    end

    CORE(["✦ VYAPARVANI<br/>Your Business. Your Voice.<br/>Your AI Workforce."])

    subgraph INTELLIGENCE["02 · INTELLIGENCE LAYER"]
        E["Multilingual NLU"]
        F["Agent Orchestration"]
        G["Seven AI Agents"]
        H["Optional Gemini Enhancement"]
    end

    subgraph APPLICATION["03 · APPLICATION LAYER"]
        I["Express API"]
        J["Authentication & Isolation"]
        K["Business Rule Engine"]
        L["Offline Sync Engine"]
    end

    subgraph DATA["04 · DATA LAYER"]
        M[("SQLite Database")]
        N["Sales & Credit"]
        O["Inventory"]
        P["Finance & Expenses"]
        Q["Customer Records"]
    end

    A --> CORE
    B --> CORE
    C --> CORE
    D --> CORE

    CORE --> E --> F --> G
    G -.-> H
    G --> I --> J --> K --> L --> M

    M --> N
    M --> O
    M --> P
    M --> Q

    style CORE fill:#5B21B6,stroke:#C4B5FD,stroke-width:4px,color:#FFFFFF
    style EXPERIENCE fill:#172554,color:#FFFFFF
    style INTELLIGENCE fill:#3B0764,color:#FFFFFF
    style APPLICATION fill:#164E63,color:#FFFFFF
    style DATA fill:#134E4A,color:#FFFFFF
    style M fill:#0F766E,color:#FFFFFF
```

### Architecture Principles

1. Modular agent architecture.
2. Server-side business logic.
3. Persistent SQLite storage.
4. Transaction-safe business operations.
5. Offline-first reliability.
6. Idempotent synchronization.
7. Optional Gemini integration.
8. Confirm-before-save financial safety.

---

## ✦ 06. SMART SALES & BILLING

### Every Sale. One Intelligent Workflow.

```mermaid
flowchart TB
    A["NEW SALE"]
    B["PRODUCT SELECTION"]
    C["BILL CALCULATION"]
    D["PAYMENT ALLOCATION"]
    E["CASH · UPI · CARD · CREDIT"]
    F["PAYMENT VALIDATION"]
    G{"APPROVAL"}
    H["TRANSACTION SAVE"]
    I["INVENTORY UPDATE"]
    J["CREDIT LEDGER UPDATE"]
    K["INVOICE GENERATION"]
    L(["SALE COMPLETED"])

    A --> B --> C --> D --> E --> F --> G
    G -->|APPROVED| H
    G -->|REVISE| D
    H --> I
    H --> J
    H --> K
    I --> L
    J --> L
    K --> L

    style G fill:#92400E,color:#FFFFFF
    style H fill:#065F46,color:#FFFFFF
    style L fill:#14532D,color:#FFFFFF
```

### Key Capabilities

- Multi-product sales.
- Cash, UPI, card and credit payments.
- Split-payment validation.
- Invoice generation.
- Inventory updates.
- Customer credit ledger integration.

---

## ✦ 07. STOCK INTELLIGENCE

### From Inventory Records to Reorder Insights.

```mermaid
flowchart TB
    A["INVENTORY DATA"]
    B["SALES HISTORY"]
    C["STOCK MOVEMENT"]
    D["SALES VELOCITY"]
    E["REORDER ANALYSIS"]
    F{"LOW STOCK?"}
    G["STOCK ALERT"]
    H["REORDER RECOMMENDATION"]
    I["SUPPLIER PO DRAFT"]

    A --> C
    B --> C
    C --> D --> E --> F
    F -->|YES| G --> H --> I
    F -->|NO| H

    style D fill:#5B21B6,color:#FFFFFF
    style H fill:#065F46,color:#FFFFFF
```

### Inventory Intelligence Features

- Current stock tracking.
- Product movement analysis.
- Sales velocity calculations.
- Low-stock identification.
- Reorder recommendations.
- Supplier purchase-order drafts.

---

## ✦ 08. UDHAAR & FINANCIAL INTELLIGENCE

### Complete Business Financial Visibility.

```mermaid
flowchart TB
    A["BUSINESS TRANSACTIONS"]
    B["CREDIT SALES"]
    C["CUSTOMER REPAYMENTS"]
    D["EXPENSE RECORDS"]

    E["CUSTOMER CREDIT LEDGER"]
    F["OUTSTANDING BALANCE"]
    G["REPAYMENT HISTORY"]
    H["ANOMALY CHECKS"]

    CORE(["✦ VYAPARVANI<br/>Financial Intelligence"])

    I["REVENUE ANALYSIS"]
    J["EXPENSE ANALYSIS"]
    K["PROFIT CALCULATION"]
    L["BUDGET VALIDATION"]
    M(["BUSINESS INSIGHTS"])

    B --> E
    C --> E
    E --> F
    E --> G
    E --> H

    A --> CORE
    D --> CORE
    E --> CORE

    CORE --> I
    CORE --> J
    I --> K
    J --> K
    K --> L --> M

    style CORE fill:#5B21B6,stroke:#C4B5FD,stroke-width:4px,color:#FFFFFF
    style E fill:#164E63,color:#FFFFFF
    style M fill:#065F46,color:#FFFFFF
```

### Financial Capabilities

- Customer credit tracking.
- Repayment monitoring.
- Outstanding balance calculation.
- Credit anomaly checks.
- Business expense tracking.
- Profit calculations.
- Budget checks.
- Financial insights.

---

## ✦ 09. OFFLINE-FIRST INTELLIGENCE

### Business Continuity Without Connectivity.

```mermaid
flowchart TB
    A["BUSINESS ACTION"]
    B["LOCAL QUEUE"]

    CORE(["✦ VYAPARVANI<br/>Intelligent Sync Engine"])

    C{"CONNECTIVITY"}
    D["SYNC REQUEST"]
    E["IDEMPOTENCY CHECK"]
    F{"DUPLICATE?"}
    G["DATABASE COMMIT"]
    H["SKIP DUPLICATE"]
    I(["SYNC COMPLETE"])

    A --> B --> CORE --> C
    C -->|ONLINE| D --> E --> F
    C -->|OFFLINE| B
    F -->|NO| G --> I
    F -->|YES| H --> I

    style CORE fill:#5B21B6,stroke:#C4B5FD,stroke-width:4px,color:#FFFFFF
    style G fill:#065F46,color:#FFFFFF
    style I fill:#134E4A,color:#FFFFFF
```

### Reliability Features

- Offline queuing for supported business entries.
- Sales, Udhar and expense synchronization.
- Connectivity-aware processing.
- Idempotency validation.
- Duplicate prevention.
- Persistent SQLite storage.

---

## ✦ 10. MULTI-BUSINESS INTELLIGENCE

VyaparVani includes three pre-seeded demo business environments.

| Business | Category | Example Operations |
|---|---|---|
| Sharma Kirana & General Store | Retail | Sales, stock and Udhar |
| KalaKriti Ethnic Boutique | Fashion | Product sales and customer management |
| Annapurna Spice Kitchen | Food Business | Sales, expenses and inventory |

**Custom Business Onboarding:** Users can also create their own business workspace.

---

## ✦ 11. APPLICATION GALLERY

### Explore the VyaparVani Experience

A visual walkthrough of the platform, interfaces, AI capabilities and business intelligence modules.

**Upload your 20 screenshots into `docs/screenshots/` using the exact filenames below.**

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
| <img src="docs/screenshots/19-multi-business-workspace.png" width="100%" alt="Multi Business Workspace"/> | <img src="docs/screenshots/20-product-experience.png" width="100%" alt="Product Experience"/> |

---

## ✦ 12. TECHNOLOGY STACK

| Layer | Technology |
|---|---|
| Frontend | React |
| Language | TypeScript |
| Build Tool | Vite |
| Backend | Node.js |
| API Framework | Express |
| Database | SQLite |
| Voice Recognition | Web Speech API |
| Speech Output | Text-to-Speech |
| AI Intelligence | Local NLU + Optional Gemini API |
| Testing | Automated Business Logic & Integration Tests |
| Deployment | Render, Docker and compatible Node.js hosts |

---

## ✦ 13. GETTING STARTED

### Prerequisites

- Node.js
- npm
- Git
- Modern web browser

### Clone Repository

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

Open your browser:

```text
http://localhost:3000
```

Click **Enter Live Demo Workspace** to explore the application.

### Environment Configuration

VyaparVani supports zero-key startup through deterministic local NLU and SQL tools.

Optional Gemini enhancement can be enabled using:

```env
GEMINI_API_KEY=your_api_key_here
```

Refer to `.env.example` for environment configuration.

### Docker Deployment

```bash
docker compose up --build
```

The application is available at:

```text
http://localhost:3000
```

### Run Automated Tests

```bash
npm test
```

### Test Coverage

- Business rules.
- Split-payment validation.
- Credit balance calculations.
- Inventory reorder calculations.
- Multilingual voice intent parsing.
- UPI and feedback utilities.
- Authentication isolation.
- Offline synchronization idempotency.

---

## ✦ 14. DEPLOYMENT

### Production Deployment

VyaparVani includes an Express backend and SQLite persistence. A static-only GitHub Pages deployment cannot run the complete backend application.

### Recommended: Render

1. Connect the GitHub repository.
2. Select the `main` branch.
3. Set Root Directory to `.`.
4. Set Build Command:

```bash
npm install && npm run build
```

5. Set Start Command:

```bash
npm start
```

6. Configure optional environment variables.
7. Deploy the application.

The repository includes `render.yaml` for deployment configuration.

### Other Deployment Options

- Railway
- Koyeb
- DigitalOcean
- Docker-compatible hosting
- Google Cloud Run

**Production Note:** Configure persistent storage for SQLite and verify the hosting platform's filesystem and database persistence requirements before deployment.

---

## ✦ 15. SECURITY & DATA RELIABILITY

| Principle | Implementation |
|---|---|
| Financial Safety | Confirm-before-save |
| Business Validation | Rule-based validation |
| Duplicate Prevention | Idempotent synchronization |
| Data Persistence | SQLite |
| Business Isolation | Authentication isolation |
| Offline Reliability | Local queuing |
| AI Availability | Deterministic fallback |

---

## ✦ 16. PRODUCT ROADMAP

Potential future directions:

- [ ] Expanded regional-language coverage.
- [ ] Advanced demand forecasting.
- [ ] Enhanced business analytics.
- [ ] Supplier intelligence expansion.
- [ ] Business benchmarking.
- [ ] Additional messaging integrations.
- [ ] Advanced reporting and exports.
- [ ] Expanded automated testing.

---

## ✦ 17. CONTRIBUTING

Contributions, suggestions, bug reports and feature requests are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Implement your changes.
4. Run relevant tests.
5. Submit a pull request.

---

## ✦ 18. PROJECT CREATOR

### Mansi Kushwaha
**Creator & Developer — VyaparVani**

VyaparVani is built around a simple belief:

> Technology should adapt to people, not force people to adapt to technology.

The vision is to make intelligent business management more accessible, conversational and practical for India's small-business ecosystem.

---

## ✦ 19. LICENSE

This project is licensed under the MIT License.

See [LICENSE](LICENSE) for details.

---

<p align="center">
  <h2>✦ VYAPARVANI</h2>
  <h3>Your Business. Your Voice. Your AI Workforce.</h3>
  <p>Speak Naturally. Operate Intelligently. Grow Confidently.</p>
  <a href="https://github.com/Mansi232323/VyaparVani">EXPLORE THE PROJECT ON GITHUB</a>
</p>
