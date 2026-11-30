import type { AgentId } from '../types/index';

export interface AgentProfileMeta {
  id: AgentId;
  code: string;
  name: string;
  shortName: string;
  specialty: string;
  headline: string;
  description: string;
  accentHex: string;
  voicePlaceholder: string;
  sampleCommands: string[];
  route: string;
}

export const AGENT_PROFILES: AgentProfileMeta[] = [
  {
    id: 'vani',
    code: '01',
    name: 'Vani Voice Agent',
    shortName: 'Vani Voice',
    specialty: 'Multilingual Voice & NLU Studio',
    headline: 'Speak naturally across 12 Indian languages with live entity extraction',
    description: 'Captures speech, identifies intent, extracts customer/product/amount entities, and maintains hands-free conversational continuity.',
    accentHex: '#8157FF',
    voicePlaceholder: 'Boliye: "Ramesh ne 500 rupaye ka samaan udhaar liya" ya "Aaj ki total sales kitni hui?"',
    sampleCommands: [
      'Aaj ki total sales kitni hui?',
      'Ramesh ne 500 rupaye ka samaan udhaar liya',
      'Amul Milk kitna stock bacha hai?',
      'Kal Sita ne 300 rupaye cash diye',
    ],
    route: '/app/agent/vani',
  },
  {
    id: 'sales',
    code: '02',
    name: 'Vyapar Sales Agent',
    shortName: 'Vyapar Sales',
    specialty: 'Voice Billing & Split-Payment Cashier',
    headline: 'Create itemized bills and reconcile Cash, UPI, Card, and Credit by voice',
    description: 'Drafts invoices from spoken product quantities, enforces split-payment accuracy, and prevents duplicate counter bills.',
    accentHex: '#32C997',
    voicePlaceholder: 'Boliye: "2 India Gate Basmati Rice ka UPI bill banao" ya "Is hafte sabse zyada kya bika?"',
    sampleCommands: [
      '2 India Gate Basmati Rice ka UPI bill banao',
      'Aaj ki total sales kitni hui?',
      'Is hafte sabse zyada kya bika?',
      '1 Fortune Mustard Oil cash bill banao',
    ],
    route: '/app/agent/sales',
  },
  {
    id: 'udhar',
    code: '03',
    name: 'Udhar Credit Agent',
    shortName: 'Udhar Credit',
    specialty: 'Credit Khata & Risk Desk',
    headline: 'Record udhaar, track partial repayments, and hear overdue balances aloud',
    description: 'Validates customer credit limits, detects unusual balance spikes, and prepares confirmation-gated khata updates.',
    accentHex: '#D6B46A',
    voicePlaceholder: 'Boliye: "Vikram Patel ka kitna udhaar baaki hai?" ya "Sita ne 300 rupaye cash diye"',
    sampleCommands: [
      'Ramesh ne 500 rupaye ka samaan udhaar liya',
      'Sita ne 300 rupaye cash diye',
      'Vikram Patel ka kitna udhaar baaki hai?',
      'Ramesh ka balance kitna hai?',
    ],
    route: '/app/agent/udhar',
  },
  {
    id: 'stock',
    code: '04',
    name: 'Stock Intelligence Agent',
    shortName: 'Stock Intel',
    specialty: 'Inventory Radar & Reorder Planner',
    headline: 'Monitor stock cover days and draft supplier purchase orders by voice',
    description: 'Computes 14-day sales velocity, highlights urgent low-stock SKUs, and builds supplier procurement drafts.',
    accentHex: '#60A5FA',
    voicePlaceholder: 'Boliye: "Kam stock items dikhao" ya "Stock kam hai supplier order message bana do"',
    sampleCommands: [
      'Kam stock items dikhao',
      'Stock kam hai aur supplier ko order bhejne ke liye message bana do',
      'Amul Milk kitna stock bacha hai?',
      'India Gate Basmati Rice stock check karo',
    ],
    route: '/app/agent/stock',
  },
  {
    id: 'finance',
    code: '05',
    name: 'Finance Intelligence Agent',
    shortName: 'Finance Intel',
    specialty: 'Voice CFO & Daily Reconciliation',
    headline: 'Track real-time P&L, payment settlements, and voice-logged expenses',
    description: 'Reconciles Cash vs UPI vs Card revenue, evaluates daily PO budget compliance, and logs shop expenses.',
    accentHex: '#A78BFA',
    voicePlaceholder: 'Boliye: "Bijli bill 1200 rupaye kharch hua" ya "Aaj ki total sales kitni hui?"',
    sampleCommands: [
      'Aaj ki total sales kitni hui?',
      'Kal ki report sunao',
      'Electricity bill 1200 rupaye expense add karo',
      'Give me today complete business health summary and priority action plan',
    ],
    route: '/app/agent/finance',
  },
  {
    id: 'crm',
    code: '06',
    name: 'Customer Relationship Agent',
    shortName: 'CRM Studio',
    specialty: 'Retention & WhatsApp Messaging Studio',
    headline: 'Segment VIP & at-risk buyers and compose spoken WhatsApp reminders',
    description: 'Drafts polite Hindi, Hinglish, and English collection reminders, VIP offers, and customer retention messages.',
    accentHex: '#F3B64A',
    voicePlaceholder: 'Boliye: "Vikram ke liye payment reminder message banao" ya "Ramesh ko VIP thank you draft karo"',
    sampleCommands: [
      'Vikram ke liye payment reminder message banao',
      'Ramesh ko VIP thank you message draft karo',
      'Sita ke liye udhaar reminder banao',
      'Stock kam hai aur supplier ko order bhejne ke liye message bana do',
    ],
    route: '/app/agent/crm',
  },
  {
    id: 'strategy',
    code: '07',
    name: 'Business Strategy Agent',
    shortName: 'Strategy Room',
    specialty: 'Executive Voice Copilot & Action Planner',
    headline: 'Ask open-ended strategic questions grounded strictly in live business figures',
    description: 'Synthesizes revenue, credit risk, and stock velocity into concrete daily owner action plans.',
    accentHex: '#F06C7A',
    voicePlaceholder: 'Boliye: "Aaj mere business ki sabse badi priority kya hai?"',
    sampleCommands: [
      'Give me today complete business health summary and priority action plan',
      'Aaj mere business mein sabse pehle kya action lena chahiye?',
      'Udhaar recovery aur cash flow kaise badhayein?',
      'Which low-stock items risk lost sales this week?',
    ],
    route: '/app/agent/strategy',
  },
];

export function getAgentProfile(agentId: string | undefined): AgentProfileMeta {
  return AGENT_PROFILES.find((a) => a.id === agentId) ?? AGENT_PROFILES[0];
}
