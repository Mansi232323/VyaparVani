import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';
import { getDb } from '../db/database';
import { writeAuditLog, type AuthUser } from '../auth/auth';
import {
  createCreditOrRepaymentTransaction,
  createSaleTransaction,
  getDashboardSummary,
  getReorderIntelForBusiness,
  getSalesForBusiness,
  mapCustomerRow,
  mapProductRow,
} from '../services/businessService';
import { formatINR } from '../../src/utils/businessRules';
import {
  buildUpiPayUri,
  deriveFeedbackSentiment,
  isValidUpiId,
  parseUpiUri,
} from '../../src/utils/upiUtils';
import { parseVoiceCommandDeterministic, type ParsedIntentType } from './intentEngine';
import type {
  AgentDefinition,
  AgentId,
  AgentStepTrace,
  LanguageCode,
  OrchestratorResponse,
} from '../../src/types/index';

export const SEVEN_AGENTS: AgentDefinition[] = [
  {
    id: 'vani',
    name: 'Vani Voice Agent',
    role: 'Multilingual Voice & NLU Specialist',
    responsibilities: [
      'Capture spoken transcripts across Hindi, Hinglish, English & regional languages',
      'Identify intent & extract customer, product, amount, and date entities',
      'Generate natural spoken confirmations & voice responses',
    ],
    tools: ['speech_transcribe', 'intent_classifier', 'entity_extractor', 'tts_responder'],
    status: 'idle',
  },
  {
    id: 'sales',
    name: 'Vyapar Sales Agent',
    role: 'Sales, Billing & Split Payment Specialist',
    responsibilities: [
      'Prepare itemized bills with automatic tax & discount calculation',
      'Validate Cash / UPI / Card / Credit split payment sums',
      'Generate invoice numbers & prevent duplicate submissions',
    ],
    tools: ['validate_sale', 'create_invoice', 'reconcile_payments'],
    status: 'idle',
  },
  {
    id: 'udhar',
    name: 'Udhar Credit Agent',
    role: 'Credit Ledger & Risk Specialist',
    responsibilities: [
      'Record customer udhaar credit & partial repayments with confirmation',
      'Compute accurate outstanding balances & flag overdue accounts',
      'Detect unusual credit spikes exceeding limits',
    ],
    tools: ['add_credit_entry', 'record_repayment', 'audit_credit_risk'],
    status: 'idle',
  },
  {
    id: 'stock',
    name: 'Stock Intelligence Agent',
    role: 'Inventory & Reorder Specialist',
    responsibilities: [
      'Monitor real-time stock quantities & minimum thresholds',
      'Analyze 14-day sales velocity & days of cover remaining',
      'Compute prioritized reorder quantities & supplier procurement lists',
    ],
    tools: ['query_stock', 'detect_low_stock', 'predict_reorder'],
    status: 'idle',
  },
  {
    id: 'finance',
    name: 'Finance Intelligence Agent',
    role: 'Financial Analytics & Reconciliation Specialist',
    responsibilities: [
      'Calculate daily sales, monthly revenue, expenses & estimated profit',
      'Reconcile Cash vs UPI vs Card settlements',
      'Check purchase order estimates against configured daily budget',
    ],
    tools: ['query_financials', 'reconcile_daily_cash', 'check_purchase_budget'],
    status: 'idle',
  },
  {
    id: 'crm',
    name: 'Customer Relationship Agent',
    role: 'Customer Communication & Retention Specialist',
    responsibilities: [
      'Analyze customer purchase history & segmentation (VIP / Regular / At-Risk)',
      'Draft polite WhatsApp payment reminders in customer preferred language',
      'Compose structured supplier purchase order messages',
    ],
    tools: ['draft_whatsapp_reminder', 'draft_supplier_message', 'segment_customers'],
    status: 'idle',
  },
  {
    id: 'strategy',
    name: 'Business Strategy Agent',
    role: 'Executive Intelligence & Copilot Coordinator',
    responsibilities: [
      'Coordinate multi-agent workflows on complex merchant goals',
      'Answer open-ended business questions grounded in live SQL metrics',
      'Identify operational risks & prioritize daily action plans',
    ],
    tools: ['orchestrate_agents', 'executive_briefing', 'copilot_qa'],
    status: 'idle',
  },
];

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 10 && key !== 'MY_GEMINI_API_KEY');
}

function recordAgentActivity(
  businessId: string,
  workflowId: string,
  step: AgentStepTrace,
  inputSummary: string,
): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO agent_activities (id, business_id, workflow_id, agent_id, agent_name, action, input_summary, output_summary, status, duration_ms, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    `act-${crypto.randomUUID().slice(0, 10)}`,
    businessId,
    workflowId,
    step.agentId,
    step.agentName,
    step.action,
    inputSummary,
    step.outputSummary,
    step.status,
    step.durationMs,
    new Date().toISOString(),
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise.finally(() => {
      if (timer) clearTimeout(timer);
    }),
    new Promise<T>((resolve) => {
      timer = setTimeout(() => resolve(fallback), ms);
    }),
  ]);
}

async function enhanceIntentWithGemini(
  transcript: string,
  language: LanguageCode,
  customerNames: string[],
  productNames: string[],
): Promise<{
  intent?: ParsedIntentType;
  customerName?: string;
  amount?: number;
  productQuery?: string;
  paymentMethod?: 'cash' | 'upi' | 'card' | 'credit';
  quantity?: number;
  tableNumber?: number;
  size?: string;
} | null> {
  if (!isGeminiConfigured()) return null;
  try {
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Command (${language}): "${transcript}"\nKnown customers: ${customerNames.slice(0, 20).join(', ')}\nKnown products: ${productNames.slice(0, 25).join(', ')}`,
        config: {
          systemInstruction:
            'You are Vani, the NLU parser for Indian SMB business management. Classify the command into one intent and extract entities accurately. Never invent amounts.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              intent: {
                type: Type.STRING,
                description:
                  'One of: ADD_CREDIT, RECORD_PAYMENT, CREATE_SALE, QUERY_SALES_TODAY, QUERY_REPORT_YESTERDAY, QUERY_STOCK, QUERY_LOW_STOCK, MULTI_AGENT_REORDER_DRAFT, QUERY_CUSTOMER_BALANCE, QUERY_TOP_PRODUCTS, RESTAURANT_ORDER, BOUTIQUE_INVENTORY, ADD_EXPENSE, COPILOT_SUMMARY',
              },
              customerName: { type: Type.STRING },
              amount: { type: Type.NUMBER },
              productQuery: { type: Type.STRING },
              paymentMethod: { type: Type.STRING },
              quantity: { type: Type.NUMBER },
              tableNumber: { type: Type.NUMBER },
              size: { type: Type.STRING },
            },
            required: ['intent'],
          },
        },
      }),
      3500,
      null,
    );
    if (!response) return null;
    const text = (response.text ?? '').trim();
    if (!text) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function generateCopilotInsightWithGemini(
  question: string,
  factsJson: string,
  language: LanguageCode,
): Promise<string | null> {
  if (!isGeminiConfigured()) return null;
  try {
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Merchant Question (${language}): "${question}"\n\nVerified Business Data JSON:\n${factsJson}`,
        config: {
          systemInstruction:
            'You are the Business Strategy Agent in VyaparVani. Answer concisely in 2-4 sentences using ONLY the verified business figures provided. Never invent numbers or external claims. If the merchant uses Hinglish or Hindi, respond clearly in accessible Hinglish/English.',
        },
      }),
      4500,
      null,
    );
    if (!response) return null;
    return (response.text ?? '').trim() || null;
  } catch {
    return null;
  }
}

export async function runAgentOrchestrator(params: {
  businessId: string;
  user: AuthUser;
  transcript: string;
  language: LanguageCode;
  skipGeminiNlu?: boolean;
  skipGeminiInsight?: boolean;
}): Promise<OrchestratorResponse> {
  const db = getDb();
  const workflowId = `wf-${crypto.randomUUID().slice(0, 10)}`;
  const startAll = Date.now();
  const aiMode: 'gemini' | 'deterministic' = isGeminiConfigured() ? 'gemini' : 'deterministic';

  const bizRow = db.prepare('SELECT * FROM businesses WHERE id = ?').get(params.businessId) as
    | { id: string; name: string; type: string; language: string }
    | undefined;
  const settingsRow = db
    .prepare('SELECT daily_purchase_budget, upi_id FROM business_settings WHERE business_id = ?')
    .get(params.businessId) as { daily_purchase_budget: number; upi_id?: string } | undefined;

  const custRows = db
    .prepare('SELECT * FROM customers WHERE business_id = ?')
    .all(params.businessId) as Record<string, unknown>[];
  const customers = custRows.map(mapCustomerRow);

  const prodRows = db
    .prepare('SELECT * FROM products WHERE business_id = ? AND is_active = 1')
    .all(params.businessId) as Record<string, unknown>[];
  const products = prodRows.map(mapProductRow);

  // Step 1: Vani Voice Agent parses command deterministically first; invoke Gemini NLU only when ambiguous
  const deterministic = parseVoiceCommandDeterministic(params.transcript, params.language, {
    customers,
    products,
  });

  let finalIntent = deterministic.intent;
  const entities = { ...deterministic.entities };

  const shouldUseGeminiNlu =
    aiMode === 'gemini' && !params.skipGeminiNlu && deterministic.intent === 'COPILOT_SUMMARY';

  if (shouldUseGeminiNlu) {
    const geminiParsed = await enhanceIntentWithGemini(
      params.transcript,
      params.language,
      customers.map((c) => c.name),
      products.map((p) => p.name),
    );
    if (geminiParsed?.intent) {
      finalIntent = geminiParsed.intent;
      if (geminiParsed.customerName && !entities.customerName) entities.customerName = geminiParsed.customerName;
      if (geminiParsed.amount && !entities.amount) entities.amount = geminiParsed.amount;
      if (geminiParsed.productQuery && !entities.productQuery) entities.productQuery = geminiParsed.productQuery;
      if (geminiParsed.tableNumber && !entities.tableNumber) entities.tableNumber = geminiParsed.tableNumber;
      if (geminiParsed.size && !entities.size) entities.size = geminiParsed.size;
    }
  }

  const agentTrace: AgentStepTrace[] = [];
  const vaniStep: AgentStepTrace = {
    agentId: 'vani',
    agentName: 'Vani Voice Agent',
    status: 'completed',
    action: `Parsed intent ${finalIntent}`,
    outputSummary: `Extracted entities from "${params.transcript.slice(0, 60)}"`,
    durationMs: Math.max(12, Date.now() - startAll),
  };
  agentTrace.push(vaniStep);
  recordAgentActivity(params.businessId, workflowId, vaniStep, params.transcript);

  const langIsHindi = params.language === 'hi-IN' || params.language === 'hinglish';

  // UPI & Feedback specialist routing
  if (finalIntent === 'GENERATE_UPI_QR') {
    const merchantUpi = (entities.upiId || settingsRow?.upi_id || '').trim() || 'vyaparvani@okaxis';
    const payeeName = bizRow?.name || 'VyaparVani Store';
    const amount = entities.amount && entities.amount > 0 ? Number(entities.amount) : undefined;
    const cust = entities.customerName
      ? customers.find((c) => c.name.toLowerCase().includes(entities.customerName!.toLowerCase()))
      : undefined;
    const customerLabel = cust?.name || entities.customerName;
    const note = customerLabel
      ? `Payment from ${customerLabel}`
      : 'Counter UPI QR Collection';
    const transactionRef = `VV${Date.now().toString().slice(-8)}`;
    const upiUri = buildUpiPayUri({
      upiId: merchantUpi,
      payeeName,
      amount,
      note,
      transactionRef,
    });

    const salesStep: AgentStepTrace = {
      agentId: 'sales',
      agentName: 'Vyapar Sales Agent',
      status: 'completed',
      action: 'Generated Dynamic UPI QR',
      outputSummary: `${merchantUpi}${amount ? ` · ${formatINR(amount)}` : ''}${customerLabel ? ` · ${customerLabel}` : ''}`,
      durationMs: 18,
    };
    agentTrace.push(salesStep);
    recordAgentActivity(params.businessId, workflowId, salesStep, params.transcript);

    const spokenText = langIsHindi
      ? `${payeeName} ke UPI ID ${merchantUpi} par${amount ? ` ${amount} rupaye ka` : ''} UPI QR taiyaar hai${customerLabel ? ` (${customerLabel} ke liye)` : ''}. Scan karke payment confirm karein.`
      : `Dynamic UPI QR ready for ${payeeName} (${merchantUpi})${amount ? ` for ${formatINR(amount)}` : ''}${customerLabel ? ` from ${customerLabel}` : ''}.`;

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: false,
      data: {
        upiId: merchantUpi,
        payeeName,
        amount: amount || 0,
        customerId: cust?.id || null,
        customerName: customerLabel || '',
        note,
        transactionRef,
        upiUri,
      },
      agentTrace,
    };
  }

  if (finalIntent === 'SET_UPI_ID') {
    const nextUpi = (entities.upiId || '').trim();
    if (!isValidUpiId(nextUpi)) {
      const errMsg = langIsHindi
        ? 'Valid UPI ID bolen ya likhein, jaise sharmakirna@okaxis.'
        : 'Please specify a valid UPI ID such as store@okaxis.';
      return {
        workflowId,
        intent: finalIntent,
        aiMode,
        spokenText: errMsg,
        displayText: errMsg,
        language: params.language,
        requiresConfirmation: false,
        agentTrace,
      };
    }

    const finStep: AgentStepTrace = {
      agentId: 'finance',
      agentName: 'Finance Intelligence Agent',
      status: 'awaiting_confirmation',
      action: 'Prepared Merchant UPI ID Update',
      outputSummary: `Set UPI VPA to ${nextUpi}`,
      durationMs: 14,
    };
    agentTrace.push(finStep);
    recordAgentActivity(params.businessId, workflowId, finStep, params.transcript);

    const spokenText = langIsHindi
      ? `Store ka Merchant UPI ID ${nextUpi} set karne ke liye confirm karein.`
      : `Ready to update your Merchant UPI ID to ${nextUpi}. Confirm to save.`;

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: true,
      pendingAction: {
        actionType: 'SET_UPI_ID',
        title: 'Confirm Merchant UPI ID',
        summary: `Set store UPI ID to ${nextUpi}`,
        payload: { upiId: nextUpi },
      },
      agentTrace,
    };
  }

  if (finalIntent === 'PARSE_UPI_SCAN') {
    const parsed = parseUpiUri(entities.upiUri || params.transcript);
    const finStep: AgentStepTrace = {
      agentId: 'finance',
      agentName: 'Finance Intelligence Agent',
      status: 'completed',
      action: 'Decoded Scanned UPI Payload',
      outputSummary: parsed.valid
        ? `${parsed.payeeName} (${parsed.upiId})${parsed.amount ? ` · ${formatINR(parsed.amount)}` : ''}`
        : parsed.error || 'Invalid UPI QR payload',
      durationMs: 12,
    };
    agentTrace.push(finStep);
    recordAgentActivity(params.businessId, workflowId, finStep, params.transcript);

    const spokenText = parsed.valid
      ? langIsHindi
        ? `UPI QR scan read ho gaya: ${parsed.payeeName} (${parsed.upiId})${parsed.amount ? `, amount ${parsed.amount} rupaye` : ''}.`
        : `Decoded UPI QR for ${parsed.payeeName} (${parsed.upiId})${parsed.amount ? ` for ${formatINR(parsed.amount)}` : ''}.`
      : parsed.error || 'Could not decode UPI QR string.';

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: false,
      data: { parsedUpi: parsed },
      agentTrace,
    };
  }

  if (finalIntent === 'ADD_FEEDBACK') {
    const targetName = entities.customerName || 'Walk-in Customer';
    const matchedCust = customers.find((c) =>
      c.name.toLowerCase().includes(targetName.toLowerCase()),
    );
    const resolvedName = matchedCust?.name || targetName;
    const rating = Math.min(5, Math.max(1, Number(entities.rating || 5)));
    const sentiment = entities.sentiment || deriveFeedbackSentiment(rating);
    const category = entities.feedbackCategory || 'store';
    const comment = (entities.description || params.transcript).trim();

    const crmStep: AgentStepTrace = {
      agentId: 'crm',
      agentName: 'Customer Relationship Agent',
      status: 'awaiting_confirmation',
      action: 'Prepared Customer Feedback Entry',
      outputSummary: `${resolvedName} · ${rating}/5 stars (${sentiment}, ${category})`,
      durationMs: 18,
    };
    agentTrace.push(crmStep);
    recordAgentActivity(params.businessId, workflowId, crmStep, params.transcript);

    const spokenText = langIsHindi
      ? `${resolvedName} ka ${rating} star ${sentiment} feedback (${category}) save karne ke liye confirm karein.`
      : `Ready to save ${rating}-star ${sentiment} feedback from ${resolvedName} under ${category}. Please confirm.`;

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: true,
      pendingAction: {
        actionType: 'ADD_FEEDBACK',
        title: 'Confirm Customer Feedback',
        summary: `${resolvedName} · ${rating}/5 Stars (${sentiment}) · "${comment.slice(0, 90)}"`,
        payload: {
          customerId: matchedCust?.id || null,
          customerName: resolvedName,
          rating,
          sentiment,
          category,
          comment,
          source: 'voice',
        },
      },
      agentTrace,
    };
  }

  if (finalIntent === 'QUERY_FEEDBACK') {
    const rows = db
      .prepare('SELECT customer_name, rating, sentiment, category, comment, status FROM customer_feedback WHERE business_id = ? ORDER BY created_at DESC')
      .all(params.businessId) as {
        customer_name: string;
        rating: number;
        sentiment: string;
        category: string;
        comment: string;
        status: string;
      }[];

    const filtered = entities.sentiment
      ? rows.filter((r) => r.sentiment === entities.sentiment)
      : rows;
    const avg =
      rows.length > 0
        ? Math.round((rows.reduce((s, r) => s + Number(r.rating), 0) / rows.length) * 10) / 10
        : 0;
    const negCount = rows.filter((r) => r.sentiment === 'negative').length;
    const openCount = rows.filter((r) => r.status === 'open').length;

    const crmStep: AgentStepTrace = {
      agentId: 'crm',
      agentName: 'Customer Relationship Agent',
      status: 'completed',
      action: 'Analyzed Customer Feedback',
      outputSummary: `${rows.length} reviews · Avg ${avg}/5 · ${negCount} negative · ${openCount} open`,
      durationMs: 16,
    };
    agentTrace.push(crmStep);
    recordAgentActivity(params.businessId, workflowId, crmStep, params.transcript);

    const latest = filtered[0];
    const spokenText =
      rows.length > 0
        ? langIsHindi
          ? `Kul ${rows.length} customer feedback hain, average rating ${avg} out of 5 hai (${negCount} negative, ${openCount} open follow-up).${latest ? ` Latest: ${latest.customer_name} (${latest.rating} star): ${latest.comment}` : ''}`
          : `You have ${rows.length} customer reviews averaging ${avg}/5 stars (${negCount} negative, ${openCount} open).${latest ? ` Latest from ${latest.customer_name} (${latest.rating}/5): "${latest.comment}".` : ''}`
        : 'No customer feedback entries recorded yet.';

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: false,
      data: {
        totalCount: rows.length,
        avgRating: avg,
        negativeCount: negCount,
        openCount,
        latest: filtered.slice(0, 3),
      },
      agentTrace,
    };
  }

  // Route across specialist agents
  if (finalIntent === 'ADD_CREDIT') {
    const targetName = entities.customerName || 'Ramesh Kumar';
    const amount = Number(entities.amount || 500);
    const matchedCust = customers.find((c) =>
      c.name.toLowerCase().includes(targetName.toLowerCase()),
    );
    const currentBal = matchedCust ? matchedCust.outstandingBalance : 0;
    const projectedBal = currentBal + amount;
    const warnings: string[] = [];
    if (matchedCust && projectedBal > matchedCust.creditLimit) {
      warnings.push(`Exceeds credit limit of ${formatINR(matchedCust.creditLimit)}.`);
    }

    const udharStep: AgentStepTrace = {
      agentId: 'udhar',
      agentName: 'Udhar Credit Agent',
      status: 'awaiting_confirmation',
      action: 'Prepared Udhaar Credit Entry',
      outputSummary: `${matchedCust?.name || targetName}: +${formatINR(amount)} (Projected balance: ${formatINR(projectedBal)})`,
      durationMs: 24,
    };
    agentTrace.push(udharStep);
    recordAgentActivity(params.businessId, workflowId, udharStep, `${targetName} ₹${amount}`);

    const spokenText = langIsHindi
      ? `${matchedCust?.name || targetName} ke khate mein ${amount} rupaye udhaar jodne ke liye taiyaar hai. Naya balance ${projectedBal} rupaye hoga. Kripya confirm karein.`
      : `Ready to record ${formatINR(amount)} credit for ${matchedCust?.name || targetName}. Projected balance is ${formatINR(projectedBal)}. Please confirm to save.`;

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: true,
      pendingAction: {
        actionType: 'ADD_CREDIT',
        title: 'Confirm Udhaar Credit Entry',
        summary: `Add ${formatINR(amount)} udhaar for ${matchedCust?.name || targetName}`,
        warnings,
        payload: {
          customerId: matchedCust?.id,
          customerName: matchedCust?.name || targetName,
          amount,
          entryType: 'credit_given',
          description: params.transcript,
          previousBalance: currentBal,
          projectedBalance: projectedBal,
        },
      },
      agentTrace,
    };
  }

  if (finalIntent === 'RECORD_PAYMENT') {
    const targetName = entities.customerName || 'Sita Devi';
    const amount = Number(entities.amount || 200);
    const method = entities.paymentMethod === 'upi' || entities.paymentMethod === 'card' ? entities.paymentMethod : 'cash';
    const matchedCust = customers.find((c) =>
      c.name.toLowerCase().includes(targetName.toLowerCase()),
    );
    const currentBal = matchedCust ? matchedCust.outstandingBalance : 0;
    const projectedBal = Math.max(0, currentBal - amount);

    const udharStep: AgentStepTrace = {
      agentId: 'udhar',
      agentName: 'Udhar Credit Agent',
      status: 'awaiting_confirmation',
      action: 'Prepared Repayment Entry',
      outputSummary: `${matchedCust?.name || targetName}: -${formatINR(amount)} via ${method.toUpperCase()} (New balance: ${formatINR(projectedBal)})`,
      durationMs: 21,
    };
    agentTrace.push(udharStep);
    recordAgentActivity(params.businessId, workflowId, udharStep, `${targetName} ₹${amount} ${method}`);

    const spokenText = langIsHindi
      ? `${matchedCust?.name || targetName} se ${amount} rupaye ${method} payment jama karne ke liye confirm karein. Baaki balance ${projectedBal} rupaye bachega.`
      : `Ready to record ${formatINR(amount)} ${method.toUpperCase()} payment from ${matchedCust?.name || targetName}. Remaining balance will be ${formatINR(projectedBal)}. Please confirm.`;

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: true,
      pendingAction: {
        actionType: 'RECORD_PAYMENT',
        title: 'Confirm Customer Repayment',
        summary: `Record ${formatINR(amount)} (${method.toUpperCase()}) received from ${matchedCust?.name || targetName}`,
        payload: {
          customerId: matchedCust?.id,
          customerName: matchedCust?.name || targetName,
          amount,
          entryType: 'payment_received',
          paymentMethod: method,
          dateOffsetDays: entities.dateOffsetDays || 0,
          description: params.transcript,
          previousBalance: currentBal,
          projectedBalance: projectedBal,
        },
      },
      agentTrace,
    };
  }

  if (finalIntent === 'CREATE_SALE') {
    const qty = Number(entities.quantity || 1);
    const matchedProduct = entities.productQuery
      ? products.find((p) => p.name.toLowerCase().includes(entities.productQuery!.toLowerCase()))
      : products[0];
    const unitPrice = matchedProduct ? matchedProduct.sellingPrice : Number(entities.amount || 100);
    const total = Number(entities.amount || qty * unitPrice);
    const method = entities.paymentMethod || 'cash';

    const salesStep: AgentStepTrace = {
      agentId: 'sales',
      agentName: 'Vyapar Sales Agent',
      status: 'awaiting_confirmation',
      action: 'Prepared Sale Bill',
      outputSummary: `${qty} × ${matchedProduct?.name || 'Counter Item'} = ${formatINR(total)} (${method.toUpperCase()})`,
      durationMs: 27,
    };
    agentTrace.push(salesStep);
    recordAgentActivity(params.businessId, workflowId, salesStep, params.transcript);

    const payments = { cash: 0, upi: 0, card: 0, credit: 0 };
    payments[method] = total;

    const spokenText = langIsHindi
      ? `${qty} ${matchedProduct?.name || 'item'} ka ${total} rupaye ka ${method} bill taiyaar hai. Save karne ke liye confirm karein.`
      : `Prepared a ${method.toUpperCase()} sale bill of ${formatINR(total)} for ${qty} × ${matchedProduct?.name || 'item'}. Confirm to save.`;

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: true,
      pendingAction: {
        actionType: 'CREATE_SALE',
        title: 'Confirm Sale Invoice',
        summary: `${qty} × ${matchedProduct?.name || 'Counter Item'} · Total ${formatINR(total)} via ${method.toUpperCase()}`,
        payload: {
          customerName: entities.customerName || 'Walk-in Customer',
          items: [
            {
              productId: matchedProduct?.id || null,
              productName: matchedProduct?.name || entities.productQuery || 'Counter Item',
              quantity: qty,
              unitPrice: matchedProduct ? matchedProduct.sellingPrice : total / qty,
              lineTotal: total,
            },
          ],
          discount: 0,
          payments,
          notes: `Voice order: ${params.transcript}`,
        },
      },
      agentTrace,
    };
  }

  if (finalIntent === 'ADD_EXPENSE') {
    const amount = Number(entities.amount || 500);
    const category = entities.expenseCategory || 'Operations';
    const method = entities.paymentMethod === 'upi' || entities.paymentMethod === 'card' ? entities.paymentMethod : 'cash';

    const finStep: AgentStepTrace = {
      agentId: 'finance',
      agentName: 'Finance Intelligence Agent',
      status: 'awaiting_confirmation',
      action: 'Prepared Expense Voucher',
      outputSummary: `${category}: ${formatINR(amount)} via ${method.toUpperCase()}`,
      durationMs: 18,
    };
    agentTrace.push(finStep);
    recordAgentActivity(params.businessId, workflowId, finStep, params.transcript);

    const spokenText = langIsHindi
      ? `${category} mein ${amount} rupaye ka kharcha darj karne ke liye confirm karein.`
      : `Ready to log ${formatINR(amount)} expense under ${category}. Please confirm.`;

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: true,
      pendingAction: {
        actionType: 'ADD_EXPENSE',
        title: 'Confirm Expense Entry',
        summary: `Record ${formatINR(amount)} expense (${category})`,
        payload: {
          category,
          amount,
          paymentMethod: method,
          description: params.transcript,
        },
      },
      agentTrace,
    };
  }

  if (finalIntent === 'ADD_CUSTOMER') {
    const custName = entities.customerName || 'New Customer';
    const phone = entities.phone || '';
    const segment = entities.segment || 'regular';
    const creditLimit = Number(entities.creditLimit || 5000);

    const crmStep: AgentStepTrace = {
      agentId: 'crm',
      agentName: 'Customer Relationship Agent',
      status: 'awaiting_confirmation',
      action: 'Prepared Customer Profile',
      outputSummary: `${custName} (${segment.toUpperCase()}${phone ? `, ${phone}` : ''}, Limit ${formatINR(creditLimit)})`,
      durationMs: 18,
    };
    agentTrace.push(crmStep);
    recordAgentActivity(params.businessId, workflowId, crmStep, params.transcript);

    const spokenText = langIsHindi
      ? `Naye customer ${custName} (${segment.toUpperCase()}, credit limit ${creditLimit} rupaye) ko add karne ke liye confirm karein.`
      : `Ready to add ${custName} (${segment.toUpperCase()}, credit limit ${formatINR(creditLimit)}). Please confirm to save.`;

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: true,
      pendingAction: {
        actionType: 'ADD_CUSTOMER',
        title: 'Confirm New Customer Profile',
        summary: `${custName} · ${segment.toUpperCase()} · Limit ${formatINR(creditLimit)}${phone ? ` · ${phone}` : ''}`,
        payload: {
          name: custName,
          phone,
          segment,
          creditLimit,
        },
      },
      agentTrace,
    };
  }

  if (finalIntent === 'ADD_SUPPLIER') {
    const supName = entities.supplierName || 'New Supplier';
    const phone = entities.phone || '';

    const stockStep: AgentStepTrace = {
      agentId: 'stock',
      agentName: 'Stock Intelligence Agent',
      status: 'awaiting_confirmation',
      action: 'Prepared Supplier Profile',
      outputSummary: `${supName}${phone ? ` (${phone})` : ''}`,
      durationMs: 17,
    };
    agentTrace.push(stockStep);
    recordAgentActivity(params.businessId, workflowId, stockStep, params.transcript);

    const spokenText = langIsHindi
      ? `Naye supplier ${supName} ko save karne ke liye confirm karein.`
      : `Ready to save supplier ${supName}${phone ? ` (${phone})` : ''}. Confirm to continue.`;

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: true,
      pendingAction: {
        actionType: 'ADD_SUPPLIER',
        title: 'Confirm New Supplier',
        summary: `Add supplier ${supName}${phone ? ` · ${phone}` : ''}`,
        payload: {
          name: supName,
          phone,
          category: 'General Wholesale',
        },
      },
      agentTrace,
    };
  }

  if (finalIntent === 'ADD_PRODUCT') {
    const prodName = entities.productQuery || 'New Product';
    const sellingPrice = Number(entities.price || 100);
    const stockQty = Number(entities.quantity || 10);
    const costPrice = Math.round(sellingPrice * 0.8);

    const stockStep: AgentStepTrace = {
      agentId: 'stock',
      agentName: 'Stock Intelligence Agent',
      status: 'awaiting_confirmation',
      action: 'Prepared New Product SKU',
      outputSummary: `${prodName} · ${formatINR(sellingPrice)} · Opening Stock ${stockQty}`,
      durationMs: 19,
    };
    agentTrace.push(stockStep);
    recordAgentActivity(params.businessId, workflowId, stockStep, params.transcript);

    const spokenText = langIsHindi
      ? `Naya product ${prodName} (selling price ${sellingPrice} rupaye, stock ${stockQty} units) add karne ke liye confirm karein.`
      : `Ready to add product ${prodName} at ${formatINR(sellingPrice)} with opening stock of ${stockQty}. Confirm to save.`;

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: true,
      pendingAction: {
        actionType: 'ADD_PRODUCT',
        title: 'Confirm New Product SKU',
        summary: `${prodName} · Sell ${formatINR(sellingPrice)} · Stock ${stockQty}`,
        payload: {
          name: prodName,
          category: 'General',
          unit: 'pcs',
          costPrice,
          sellingPrice,
          stockQty,
          minStockLevel: 5,
        },
      },
      agentTrace,
    };
  }

  if (finalIntent === 'ADJUST_STOCK') {
    const delta = Number(entities.deltaQty || 10);
    const matchedProduct = entities.productQuery
      ? products.find((p) => p.name.toLowerCase().includes(entities.productQuery!.toLowerCase()))
      : products[0];

    if (!matchedProduct) {
      const noProdText = `Could not find "${entities.productQuery || 'product'}" in active inventory.`;
      return {
        workflowId,
        intent: finalIntent,
        aiMode,
        spokenText: noProdText,
        displayText: noProdText,
        language: params.language,
        requiresConfirmation: false,
        agentTrace,
      };
    }

    const projected = Math.max(0, matchedProduct.stockQty + delta);
    const stockStep: AgentStepTrace = {
      agentId: 'stock',
      agentName: 'Stock Intelligence Agent',
      status: 'awaiting_confirmation',
      action: delta > 0 ? 'Prepared Stock Restock' : 'Prepared Stock Reduction',
      outputSummary: `${matchedProduct.name}: ${delta > 0 ? '+' : ''}${delta} ${matchedProduct.unit} (New stock: ${projected})`,
      durationMs: 20,
    };
    agentTrace.push(stockStep);
    recordAgentActivity(params.businessId, workflowId, stockStep, params.transcript);

    const spokenText = langIsHindi
      ? `${matchedProduct.name} ke stock mein ${delta > 0 ? '+' : ''}${delta} ${matchedProduct.unit} update karne ke liye confirm karein. Naya stock ${projected} ${matchedProduct.unit} hoga.`
      : `Ready to adjust ${matchedProduct.name} by ${delta > 0 ? '+' : ''}${delta} ${matchedProduct.unit} (projected: ${projected}). Confirm to save.`;

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: true,
      pendingAction: {
        actionType: 'ADJUST_STOCK',
        title: 'Confirm Inventory Stock Adjustment',
        summary: `${matchedProduct.name}: ${matchedProduct.stockQty} → ${projected} ${matchedProduct.unit}`,
        payload: {
          productId: matchedProduct.id,
          productName: matchedProduct.name,
          deltaQty: delta,
          reason: delta > 0 ? 'restock' : 'shrinkage',
        },
      },
      agentTrace,
    };
  }

  if (finalIntent === 'BOUTIQUE_ADD_VARIANT') {
    const garmentName = entities.productQuery || 'Designer Kurti';
    const size = entities.size || 'M';
    const color = entities.color || 'Royal Blue';
    const price = Number(entities.price || 1490);
    const stockQty = Number(entities.quantity || 3);

    const stockStep: AgentStepTrace = {
      agentId: 'stock',
      agentName: 'Stock Intelligence Agent',
      status: 'awaiting_confirmation',
      action: 'Prepared Boutique Garment Variant',
      outputSummary: `${garmentName} · Size ${size} · ${color} · ${formatINR(price)}`,
      durationMs: 19,
    };
    agentTrace.push(stockStep);
    recordAgentActivity(params.businessId, workflowId, stockStep, params.transcript);

    const spokenText = langIsHindi
      ? `Boutique catalogue mein ${garmentName} (Size ${size}, ${color}, ${price} rupaye, ${stockQty} pcs) add karne ke liye confirm karein.`
      : `Ready to add ${garmentName} (Size ${size}, ${color}) at ${formatINR(price)} with ${stockQty} pcs stock. Confirm to save.`;

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: true,
      pendingAction: {
        actionType: 'BOUTIQUE_ADD_VARIANT',
        title: 'Confirm Boutique Garment Variant',
        summary: `${garmentName} · Size ${size} · ${color} · ${formatINR(price)} (${stockQty} pcs)`,
        payload: {
          garmentName,
          size,
          color,
          fabric: 'Cotton Silk',
          price,
          stockQty,
        },
      },
      agentTrace,
    };
  }

  if (finalIntent === 'RESTAURANT_ORDER') {
    const tableNum = entities.tableNumber || 4;
    const qty = Number(entities.quantity || 1);
    const matchedDish = entities.productQuery
      ? products.find((p) => p.name.toLowerCase().includes(entities.productQuery!.toLowerCase()))
      : undefined;
    const menuItems = matchedDish ? [matchedDish] : products.slice(0, 2);
    const orderItems =
      menuItems.length > 0
        ? menuItems.map((m) => ({
            productId: m.id,
            name: m.name,
            quantity: matchedDish ? qty : 1,
            price: m.sellingPrice,
          }))
        : [{ name: 'Special Thali', quantity: qty > 1 ? qty : 2, price: 220 }];
    const total = orderItems.reduce((s, it) => s + it.quantity * it.price, 0);

    const salesStep: AgentStepTrace = {
      agentId: 'sales',
      agentName: 'Vyapar Sales Agent',
      status: 'awaiting_confirmation',
      action: `Prepared Table ${tableNum} KOT`,
      outputSummary: `${orderItems.map((i) => `${i.quantity}× ${i.name}`).join(', ')} (${formatINR(total)})`,
      durationMs: 22,
    };
    agentTrace.push(salesStep);
    recordAgentActivity(params.businessId, workflowId, salesStep, `Table ${tableNum}`);

    const spokenText = langIsHindi
      ? `Table number ${tableNum} ke liye ${orderItems.map((i) => `${i.quantity} ${i.name}`).join(' aur ')} ka order (${total} rupaye) taiyaar hai. Kitchen mein bhejne ke liye confirm karein.`
      : `Prepared Table ${tableNum} order (${formatINR(total)}). Confirm to send to kitchen.`;

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: true,
      pendingAction: {
        actionType: 'RESTAURANT_ORDER',
        title: `Confirm Table ${tableNum} Kitchen Order`,
        summary: `Table ${tableNum}: ${orderItems.map((i) => `${i.quantity}× ${i.name}`).join(', ')} · ${formatINR(total)}`,
        payload: {
          tableNumber: tableNum,
          items: orderItems,
          totalAmount: total,
        },
      },
      agentTrace,
    };
  }

  // Read-only & multi-agent intelligence workflows
  if (finalIntent === 'QUERY_SALES_TODAY' || finalIntent === 'QUERY_REPORT_YESTERDAY') {
    const summary = getDashboardSummary(params.businessId, 30);
    const isYesterday = finalIntent === 'QUERY_REPORT_YESTERDAY';
    const amount = isYesterday ? summary.yesterdaySales : summary.todaySales;

    const finStep: AgentStepTrace = {
      agentId: 'finance',
      agentName: 'Finance Intelligence Agent',
      status: 'completed',
      action: isYesterday ? 'Retrieved Yesterday Sales' : 'Calculated Today Sales',
      outputSummary: `Sales: ${formatINR(amount)} | Monthly: ${formatINR(summary.monthlyRevenue)} | Udhaar: ${formatINR(summary.outstandingUdhaar)}`,
      durationMs: 29,
    };
    agentTrace.push(finStep);
    recordAgentActivity(params.businessId, workflowId, finStep, params.transcript);

    const spokenText = isYesterday
      ? langIsHindi
        ? `Kal ki total sales ${amount} rupaye rahi. Pichle 30 din ka total revenue ${summary.monthlyRevenue} rupaye hai.`
        : `Yesterday's total sales were ${formatINR(amount)}. Monthly revenue stands at ${formatINR(summary.monthlyRevenue)}.`
      : langIsHindi
      ? `Aaj ab tak ${summary.todayTransactions} bills mein total ${amount} rupaye ki sales hui hai. Total baaki udhaar ${summary.outstandingUdhaar} rupaye hai.`
      : `Today's sales total ${formatINR(amount)} across ${summary.todayTransactions} transactions. Total outstanding credit is ${formatINR(summary.outstandingUdhaar)}.`;

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: false,
      data: {
        todaySales: summary.todaySales,
        yesterdaySales: summary.yesterdaySales,
        todayTransactions: summary.todayTransactions,
        monthlyRevenue: summary.monthlyRevenue,
        outstandingUdhaar: summary.outstandingUdhaar,
      },
      agentTrace,
    };
  }

  if (finalIntent === 'QUERY_STOCK' || finalIntent === 'QUERY_LOW_STOCK') {
    const query = entities.productQuery;
    const matched = query
      ? products.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()))
      : [];
    const lowItems = products.filter((p) => p.stockQty <= p.minStockLevel);

    const stockStep: AgentStepTrace = {
      agentId: 'stock',
      agentName: 'Stock Intelligence Agent',
      status: 'completed',
      action: matched.length > 0 ? `Checked Stock for ${matched[0].name}` : 'Low-Stock Inventory Audit',
      outputSummary:
        matched.length > 0
          ? `${matched[0].name}: ${matched[0].stockQty} ${matched[0].unit} remaining (Min: ${matched[0].minStockLevel})`
          : `${lowItems.length} low-stock products detected: ${lowItems.map((i) => i.name).join(', ')}`,
      durationMs: 25,
    };
    agentTrace.push(stockStep);
    recordAgentActivity(params.businessId, workflowId, stockStep, params.transcript);

    let spokenText = '';
    if (matched.length > 0 && finalIntent === 'QUERY_STOCK') {
      const p = matched[0];
      const lowNote = p.stockQty <= p.minStockLevel ? ' Yeh low stock mein hai, reorder ki zaroorat hai.' : '';
      spokenText = langIsHindi
        ? `${p.name} ka stock abhi ${p.stockQty} ${p.unit} bacha hai (minimum limit ${p.minStockLevel}).${lowNote}`
        : `${p.name} currently has ${p.stockQty} ${p.unit} in stock (minimum threshold: ${p.minStockLevel}).`;
    } else {
      spokenText =
        lowItems.length > 0
          ? langIsHindi
            ? `${lowItems.length} items kam stock mein hain: ${lowItems
                .slice(0, 4)
                .map((i) => `${i.name} (${i.stockQty} ${i.unit})`)
                .join(', ')}.`
            : `${lowItems.length} products are low in stock: ${lowItems
                .slice(0, 4)
                .map((i) => `${i.name} (${i.stockQty} ${i.unit})`)
                .join(', ')}.`
          : 'All products are well above minimum stock levels.';
    }

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: false,
      data: { matched, lowItems },
      agentTrace,
    };
  }

  if (finalIntent === 'MULTI_AGENT_REORDER_DRAFT') {
    const recs = getReorderIntelForBusiness(params.businessId);
    const budget = settingsRow?.daily_purchase_budget || 18000;
    const suppliers = db
      .prepare('SELECT * FROM suppliers WHERE business_id = ?')
      .all(params.businessId) as { id: string; name: string; phone: string }[];
    const primarySupplier = suppliers[0] || { id: '', name: 'Primary Supplier', phone: '' };

    const chosenItems =
      recs.length > 0
        ? recs.slice(0, 3).map((r) => ({
            productId: r.productId,
            name: r.productName,
            quantity: entities.quantity && recs.length === 1 ? entities.quantity : r.suggestedOrderQty,
            unitCost: Math.round(r.estimatedCost / Math.max(1, r.suggestedOrderQty)),
          }))
        : products.slice(0, 2).map((p) => ({
            productId: p.id,
            name: p.name,
            quantity: entities.quantity || 20,
            unitCost: p.costPrice,
          }));

    const totalOrderCost = chosenItems.reduce((s, it) => s + it.quantity * it.unitCost, 0);
    const withinBudget = totalOrderCost <= budget;

    const stockStep: AgentStepTrace = {
      agentId: 'stock',
      agentName: 'Stock Intelligence Agent',
      status: 'completed',
      action: 'Analyzed Stock & Sales Velocity',
      outputSummary: `Identified ${recs.length} priority items: ${chosenItems.map((i) => `${i.quantity}× ${i.name}`).join(', ')}`,
      durationMs: 31,
    };
    const finStep: AgentStepTrace = {
      agentId: 'finance',
      agentName: 'Finance Intelligence Agent',
      status: 'completed',
      action: 'Validated Purchase Budget',
      outputSummary: `Order estimate ${formatINR(totalOrderCost)} vs daily budget ${formatINR(budget)} (${withinBudget ? 'Within budget' : 'Exceeds budget'})`,
      durationMs: 19,
    };
    const whatsappDraft = `Namaste ${primarySupplier.name} ji, ${bizRow?.name || 'VyaparVani Store'} ke liye urgent stock order: ${chosenItems
      .map((i) => `${i.quantity} ${i.name}`)
      .join(', ')}. Estimated bill ${formatINR(totalOrderCost)}. Kripya aaj dispatch confirm karein. Dhanyavaad!`;

    const crmStep: AgentStepTrace = {
      agentId: 'crm',
      agentName: 'Customer Relationship Agent',
      status: 'completed',
      action: 'Drafted Supplier WhatsApp Order',
      outputSummary: `Prepared ready-to-preview WhatsApp message for ${primarySupplier.name}`,
      durationMs: 22,
    };
    const stratStep: AgentStepTrace = {
      agentId: 'strategy',
      agentName: 'Business Strategy Agent',
      status: 'awaiting_confirmation',
      action: 'Synthesized Multi-Agent Reorder Plan',
      outputSummary: `Coordinated 5 agents; awaiting merchant approval to save Purchase Order`,
      durationMs: 24,
    };

    for (const st of [stockStep, finStep, crmStep, stratStep]) {
      agentTrace.push(st);
      recordAgentActivity(params.businessId, workflowId, st, params.transcript);
    }

    const spokenText = langIsHindi
      ? `Stock, Finance aur CRM agents ne ${chosenItems.length} low-stock items ke liye ${totalOrderCost} rupaye ka supplier order aur WhatsApp message draft kar diya hai. Save karne ke liye confirm karein.`
      : `Coordinated Stock, Finance, and Relationship agents: drafted a ${formatINR(totalOrderCost)} reorder (${withinBudget ? 'within budget' : 'over budget'}) and WhatsApp message for ${primarySupplier.name}. Confirm to save the Purchase Order.`;

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: true,
      pendingAction: {
        actionType: 'CREATE_PURCHASE_ORDER',
        title: 'Approve Multi-Agent Supplier Reorder Draft',
        summary: `Draft PO for ${primarySupplier.name} · ${formatINR(totalOrderCost)}`,
        payload: {
          supplierId: primarySupplier.id,
          supplierName: primarySupplier.name,
          supplierPhone: primarySupplier.phone,
          items: chosenItems,
          totalAmount: totalOrderCost,
          whatsappDraft,
        },
      },
      data: { whatsappDraft, recommendations: recs, totalOrderCost, budget },
      agentTrace,
    };
  }

  if (finalIntent === 'QUERY_CUSTOMER_BALANCE') {
    const targetName = entities.customerName || 'Ramesh';
    const matched = customers.find((c) =>
      c.name.toLowerCase().includes(targetName.toLowerCase()),
    );
    const udharStep: AgentStepTrace = {
      agentId: 'udhar',
      agentName: 'Udhar Credit Agent',
      status: 'completed',
      action: 'Fetched Customer Balance',
      outputSummary: matched
        ? `${matched.name}: ${formatINR(matched.outstandingBalance)} outstanding`
        : `No customer found matching "${targetName}"`,
      durationMs: 16,
    };
    agentTrace.push(udharStep);
    recordAgentActivity(params.businessId, workflowId, udharStep, targetName);

    const spokenText = matched
      ? langIsHindi
        ? `${matched.name} ka kul baaki udhaar ${matched.outstandingBalance} rupaye hai.`
        : `${matched.name} has an outstanding balance of ${formatINR(matched.outstandingBalance)}.`
      : `Could not find a customer named ${targetName}.`;

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: false,
      data: { customer: matched },
      agentTrace,
    };
  }

  if (finalIntent === 'QUERY_TOP_PRODUCTS') {
    const summary = getDashboardSummary(params.businessId, 7);
    const salesStep: AgentStepTrace = {
      agentId: 'sales',
      agentName: 'Vyapar Sales Agent',
      status: 'completed',
      action: 'Ranked Weekly Top Products',
      outputSummary: summary.topProducts
        .slice(0, 3)
        .map((p) => `${p.name} (${formatINR(p.revenue)})`)
        .join(', '),
      durationMs: 24,
    };
    agentTrace.push(salesStep);
    recordAgentActivity(params.businessId, workflowId, salesStep, params.transcript);

    const top = summary.topProducts.slice(0, 3);
    const spokenText =
      top.length > 0
        ? langIsHindi
          ? `Is hafte sabse zyada bikne wale products hain: ${top.map((t) => `${t.name} (${t.qty} units, ${t.revenue} rupaye)`).join(', ')}.`
          : `Top-selling products this week: ${top.map((t) => `${t.name} (${t.qty} sold, ${formatINR(t.revenue)})`).join(', ')}.`
        : 'No sales recorded this week yet.';

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: false,
      data: { topProducts: top },
      agentTrace,
    };
  }

  if (finalIntent === 'DRAFT_WHATSAPP') {
    const targetName = entities.customerName;
    const matchedCust = targetName
      ? customers.find((c) => c.name.toLowerCase().includes(targetName.toLowerCase()))
      : customers.find((c) => c.outstandingBalance > 0) || customers[0];
    const bizName = bizRow?.name || 'VyaparVani Store';
    const isThankYou = /thank|dhanyavaad|vip|offer|festival/i.test(params.transcript);

    const draftMessage = matchedCust
      ? isThankYou
        ? `Namaste ${matchedCust.name} ji! ${bizName} ki taraf se aapke lagatar bharose ke liye dil se dhanyavaad. Aap hamare valued customer hain!`
        : matchedCust.outstandingBalance > 0
        ? `Namaste ${matchedCust.name} ji, ${bizName} se polite reminder hai ki aapka ${formatINR(matchedCust.outstandingBalance)} ka udhaar balance pending hai. Kripya suvidha anusar UPI ya cash se payment clear kar dein. Dhanyavaad!`
        : `Namaste ${matchedCust.name} ji, ${bizName} ki taraf se namaskar! Aapka khata clear hai. Naye offers ke liye store zaroor visit karein.`
      : `Namaste! ${bizName} ki taraf se aapka din shubh ho.`;

    const crmStep: AgentStepTrace = {
      agentId: 'crm',
      agentName: 'Customer Relationship Agent',
      status: 'completed',
      action: `Drafted WhatsApp Message${matchedCust ? ` for ${matchedCust.name}` : ''}`,
      outputSummary: draftMessage.slice(0, 110),
      durationMs: 18,
    };
    agentTrace.push(crmStep);
    recordAgentActivity(params.businessId, workflowId, crmStep, params.transcript);

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText: draftMessage,
      displayText: draftMessage,
      language: params.language,
      requiresConfirmation: false,
      data: { whatsappDraft: draftMessage, customer: matchedCust || null },
      agentTrace,
    };
  }

  if (finalIntent === 'QUERY_INVOICES') {
    const allSales = getSalesForBusiness(params.businessId);
    let matched = allSales;
    if (entities.invoiceNo) {
      matched = allSales.filter((s) => s.invoiceNo.toUpperCase() === entities.invoiceNo);
    } else if (entities.customerName) {
      matched = allSales.filter((s) =>
        (s.customerName || '').toLowerCase().includes(entities.customerName!.toLowerCase()),
      );
    }
    const targetSale = matched[0] || allSales[0] || null;

    const salesStep: AgentStepTrace = {
      agentId: 'sales',
      agentName: 'Vyapar Sales Agent',
      status: 'completed',
      action: 'Looked Up Issued Invoices',
      outputSummary: targetSale
        ? `Found ${targetSale.invoiceNo} (${targetSale.customerName}, ${formatINR(targetSale.totalAmount)})`
        : 'No matching invoices found',
      durationMs: 16,
    };
    agentTrace.push(salesStep);
    recordAgentActivity(params.businessId, workflowId, salesStep, params.transcript);

    const spokenText = targetSale
      ? langIsHindi
        ? `Invoice ${targetSale.invoiceNo} (${targetSale.customerName}) ka total ${formatINR(targetSale.totalAmount)} hai, status ${targetSale.paymentStatus}.`
        : `Invoice ${targetSale.invoiceNo} for ${targetSale.customerName} totals ${formatINR(targetSale.totalAmount)} (${targetSale.paymentStatus}).`
      : 'No issued invoices match that lookup yet.';

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: false,
      data: { matchedSale: targetSale, count: matched.length },
      agentTrace,
    };
  }

  if (finalIntent === 'QUERY_EXPENSES') {
    const rows = db
      .prepare('SELECT category, SUM(amount) as total FROM expenses WHERE business_id = ? GROUP BY category ORDER BY total DESC')
      .all(params.businessId) as { category: string; total: number }[];
    const totalExp = rows.reduce((s, r) => s + Number(r.total), 0);
    const topCat = rows[0];

    const finStep: AgentStepTrace = {
      agentId: 'finance',
      agentName: 'Finance Intelligence Agent',
      status: 'completed',
      action: 'Audited Expense Categories',
      outputSummary: `Total expenses ${formatINR(totalExp)}${topCat ? ` · Highest: ${topCat.category} (${formatINR(Number(topCat.total))})` : ''}`,
      durationMs: 16,
    };
    agentTrace.push(finStep);
    recordAgentActivity(params.businessId, workflowId, finStep, params.transcript);

    const spokenText = langIsHindi
      ? `Ab tak kul kharcha ${formatINR(totalExp)} hai${topCat ? `, sabse zyada ${topCat.category} mein (${formatINR(Number(topCat.total))})` : ''}.`
      : `Total recorded expenses are ${formatINR(totalExp)}${topCat ? `, led by ${topCat.category} at ${formatINR(Number(topCat.total))}` : ''}.`;

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: false,
      data: { totalExpenses: totalExp, breakdown: rows },
      agentTrace,
    };
  }

  if (finalIntent === 'BOUTIQUE_INVENTORY') {
    const variants = db
      .prepare('SELECT * FROM boutique_variants WHERE business_id = ?')
      .all(params.businessId) as Record<string, unknown>[];
    const filtered = variants.filter((v) => {
      const matchSize = !entities.size || String(v.size).toUpperCase() === entities.size;
      const matchName =
        !entities.productQuery ||
        String(v.garment_name).toLowerCase().includes(entities.productQuery.toLowerCase()) ||
        (entities.color && String(v.color).toLowerCase().includes(entities.color.toLowerCase()));
      return matchSize && matchName;
    });

    const stockStep: AgentStepTrace = {
      agentId: 'stock',
      agentName: 'Stock Intelligence Agent',
      status: 'completed',
      action: 'Checked Boutique Variant Stock',
      outputSummary: `Found ${filtered.length} matching variants`,
      durationMs: 20,
    };
    agentTrace.push(stockStep);
    recordAgentActivity(params.businessId, workflowId, stockStep, params.transcript);

    const spokenText =
      filtered.length > 0
        ? `${filtered.map((f) => `${f.garment_name} (${f.color}, Size ${f.size}): ${f.stock_qty} pcs in stock at ${formatINR(Number(f.price))}`).join('; ')}.`
        : `No matching boutique variants found in the active business. Switch to Boutique Mode or check Boutique Management.`;

    return {
      workflowId,
      intent: finalIntent,
      aiMode,
      spokenText,
      displayText: spokenText,
      language: params.language,
      requiresConfirmation: false,
      data: { variants: filtered },
      agentTrace,
    };
  }

  // COPILOT_SUMMARY (Business Strategy Agent + Finance + Stock + Udhar)
  const summary = getDashboardSummary(params.businessId, 30);
  const recs = getReorderIntelForBusiness(params.businessId);
  const facts = {
    businessName: bizRow?.name,
    businessType: bizRow?.type,
    todaySales: summary.todaySales,
    monthlyRevenue: summary.monthlyRevenue,
    totalExpenses: summary.totalExpenses,
    estimatedProfit: summary.estimatedProfit,
    outstandingUdhaar: summary.outstandingUdhaar,
    lowStockCount: summary.lowStockCount,
    lowStockItems: summary.lowStockProducts.map((p) => `${p.name} (${p.stockQty}/${p.minStockLevel})`),
    topProducts: summary.topProducts.slice(0, 3),
    overdueCustomers: summary.overdueCustomers.slice(0, 3).map((c) => ({ name: c.name, balance: c.outstandingBalance })),
    reorderPriorities: recs.slice(0, 3).map((r) => ({ name: r.productName, qty: r.suggestedOrderQty, urgency: r.urgency })),
  };

  const geminiSummary = params.skipGeminiInsight
    ? null
    : await generateCopilotInsightWithGemini(
        params.transcript,
        JSON.stringify(facts),
        params.language,
      );

  const deterministicAnswer = langIsHindi
    ? `${bizRow?.name || 'Business'} summary: Aaj ki sales ${formatINR(summary.todaySales)}, 30-day revenue ${formatINR(summary.monthlyRevenue)}, aur estimated profit ${formatINR(summary.estimatedProfit)} hai. Kul baaki udhaar ${formatINR(summary.outstandingUdhaar)} hai${summary.overdueCustomers[0] ? ` (sabse bada balance: ${summary.overdueCustomers[0].name} ${formatINR(summary.overdueCustomers[0].outstandingBalance)})` : ''}. ${summary.lowStockCount} items low stock mein hain${recs[0] ? ` — pehle ${recs[0].productName} (${recs[0].suggestedOrderQty} units) reorder karein` : ''}.`
    : `${bizRow?.name || 'Business'} brief: Today's sales are ${formatINR(summary.todaySales)}, 30-day revenue is ${formatINR(summary.monthlyRevenue)}, and estimated profit is ${formatINR(summary.estimatedProfit)}. Outstanding udhaar totals ${formatINR(summary.outstandingUdhaar)}${summary.overdueCustomers[0] ? ` (highest: ${summary.overdueCustomers[0].name} at ${formatINR(summary.overdueCustomers[0].outstandingBalance)})` : ''}. ${summary.lowStockCount} items need restocking${recs[0] ? `, led by ${recs[0].productName} (${recs[0].suggestedOrderQty} units)` : ''}.`;

  const finalAnswer = geminiSummary || deterministicAnswer;

  const stratStep: AgentStepTrace = {
    agentId: 'strategy',
    agentName: 'Business Strategy Agent',
    status: 'completed',
    action: 'Generated Data-Grounded Copilot Insight',
    outputSummary: finalAnswer.slice(0, 140),
    durationMs: Math.max(25, Date.now() - startAll),
  };
  agentTrace.push(stratStep);
  recordAgentActivity(params.businessId, workflowId, stratStep, params.transcript);

  return {
    workflowId,
    intent: finalIntent,
    aiMode,
    spokenText: finalAnswer,
    displayText: finalAnswer,
    language: params.language,
    requiresConfirmation: false,
    data: facts,
    agentTrace,
  };
}

export function confirmPendingVoiceAction(params: {
  businessId: string;
  user: AuthUser;
  workflowId: string;
  actionType: string;
  payload: Record<string, unknown>;
}): { message: string; result: Record<string, unknown>; undoToken?: { entityType: string; entityId: string } } {
  const db = getDb();
  const now = new Date().toISOString();

  if (params.actionType === 'ADD_CREDIT' || params.actionType === 'RECORD_PAYMENT') {
    const offset = Number(params.payload.dateOffsetDays || 0);
    const d = new Date();
    d.setDate(d.getDate() + offset);
    const res = createCreditOrRepaymentTransaction({
      businessId: params.businessId,
      customerId: params.payload.customerId ? String(params.payload.customerId) : undefined,
      customerName: String(params.payload.customerName || 'Customer'),
      entryType: params.actionType === 'ADD_CREDIT' ? 'credit_given' : 'payment_received',
      amount: Number(params.payload.amount),
      paymentMethod: (params.payload.paymentMethod as 'cash' | 'upi' | 'card') || 'cash',
      description: String(params.payload.description || 'Voice confirmed entry'),
      createdAt: d.toISOString(),
    });

    recordAgentActivity(
      params.businessId,
      params.workflowId,
      {
        agentId: 'udhar',
        agentName: 'Udhar Credit Agent',
        status: 'completed',
        action: params.actionType === 'ADD_CREDIT' ? 'Saved Udhaar Credit' : 'Saved Repayment',
        outputSummary: `${res.customerName}: updated balance ${formatINR(res.newBalance)}`,
        durationMs: 14,
      },
      `Confirmed by ${params.user.name}`,
    );

    writeAuditLog(
      params.businessId,
      params.user,
      `VOICE_${params.actionType}_CONFIRMED`,
      'credit_ledger',
      res.entryId,
      `${res.customerName} ₹${params.payload.amount} -> balance ₹${res.newBalance}`,
    );

    return {
      message: `${res.customerName}'s ledger updated. Current balance is ${formatINR(res.newBalance)}.`,
      result: res,
      undoToken: { entityType: 'credit_ledger', entityId: res.entryId },
    };
  }

  if (params.actionType === 'CREATE_SALE') {
    const res = createSaleTransaction({
      businessId: params.businessId,
      userId: params.user.id,
      customerName: String(params.payload.customerName || 'Walk-in Customer'),
      items: (params.payload.items as never[]) || [],
      discount: Number(params.payload.discount || 0),
      payments: (params.payload.payments as never) || { cash: 0, upi: 0, card: 0, credit: 0 },
      notes: String(params.payload.notes || ''),
    });

    recordAgentActivity(
      params.businessId,
      params.workflowId,
      {
        agentId: 'sales',
        agentName: 'Vyapar Sales Agent',
        status: 'completed',
        action: `Issued Invoice ${res.sale.invoiceNo}`,
        outputSummary: `Total ${formatINR(res.sale.totalAmount)} saved`,
        durationMs: 18,
      },
      `Confirmed by ${params.user.name}`,
    );

    writeAuditLog(
      params.businessId,
      params.user,
      'VOICE_SALE_CONFIRMED',
      'sale',
      res.sale.id,
      `Invoice ${res.sale.invoiceNo} for ₹${res.sale.totalAmount}`,
    );

    return {
      message: `Invoice ${res.sale.invoiceNo} for ${formatINR(res.sale.totalAmount)} saved successfully.`,
      result: { sale: res.sale },
      undoToken: { entityType: 'sale', entityId: res.sale.id },
    };
  }

  if (params.actionType === 'ADD_EXPENSE') {
    const expId = `exp-${crypto.randomUUID().slice(0, 10)}`;
    const amount = Number(params.payload.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Invalid expense amount.');
    }
    db.prepare(`
      INSERT INTO expenses (id, business_id, category, description, amount, payment_method, supplier_id, expense_date, created_at)
      VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)
    `).run(
      expId,
      params.businessId,
      String(params.payload.category || 'Operations'),
      String(params.payload.description || 'Voice expense'),
      amount,
      String(params.payload.paymentMethod || 'cash'),
      now.slice(0, 10),
      now,
    );

    writeAuditLog(
      params.businessId,
      params.user,
      'VOICE_EXPENSE_CONFIRMED',
      'expense',
      expId,
      `${params.payload.category} ₹${amount}`,
    );

    return {
      message: `Expense of ${formatINR(amount)} recorded under ${params.payload.category}.`,
      result: { id: expId, amount },
      undoToken: { entityType: 'expense', entityId: expId },
    };
  }

  if (params.actionType === 'RESTAURANT_ORDER') {
    const tableNum = Number(params.payload.tableNumber || 4);
    const tbl = db
      .prepare('SELECT id FROM restaurant_tables WHERE business_id = ? AND table_number = ?')
      .get(params.businessId, tableNum) as { id: string } | undefined;
    const orderId = `ro-${crypto.randomUUID().slice(0, 10)}`;
    const items = (params.payload.items as { price: number; quantity: number }[]) || [];
    const total = items.reduce((s, it) => s + it.price * it.quantity, 0);

    db.prepare(`
      INSERT INTO restaurant_orders (id, business_id, table_id, table_number, items_json, total_amount, kitchen_status, payment_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', 'unpaid', ?)
    `).run(orderId, params.businessId, tbl?.id || `tbl-${tableNum}`, tableNum, JSON.stringify(items), total, now);

    if (tbl) {
      db.prepare("UPDATE restaurant_tables SET status = 'occupied' WHERE id = ?").run(tbl.id);
    }

    writeAuditLog(
      params.businessId,
      params.user,
      'VOICE_RESTAURANT_ORDER_CONFIRMED',
      'restaurant_order',
      orderId,
      `Table ${tableNum} order ₹${total}`,
    );

    return {
      message: `Table ${tableNum} order (${formatINR(total)}) sent to kitchen.`,
      result: { orderId, tableNumber: tableNum, totalAmount: total },
    };
  }

  if (params.actionType === 'ADD_CUSTOMER') {
    const id = `cust-${crypto.randomUUID().slice(0, 10)}`;
    const custName = String(params.payload.name || 'New Customer').trim();
    db.prepare(`
      INSERT INTO customers (id, business_id, name, phone, email, segment, credit_limit, total_spent, outstanding_balance, last_purchase_at, created_at)
      VALUES (?, ?, ?, ?, '', ?, ?, 0, 0, NULL, ?)
    `).run(
      id,
      params.businessId,
      custName,
      String(params.payload.phone || ''),
      String(params.payload.segment || 'regular'),
      Number(params.payload.creditLimit || 5000),
      now,
    );

    writeAuditLog(params.businessId, params.user, 'VOICE_CUSTOMER_CONFIRMED', 'customer', id, `Added ${custName}`);
    return {
      message: `Customer ${custName} saved successfully.`,
      result: { id, name: custName },
      undoToken: { entityType: 'customer', entityId: id },
    };
  }

  if (params.actionType === 'ADD_SUPPLIER') {
    const id = `sup-${crypto.randomUUID().slice(0, 10)}`;
    const supName = String(params.payload.name || 'New Supplier').trim();
    db.prepare(`
      INSERT INTO suppliers (id, business_id, name, phone, category, address, outstanding_payable, created_at)
      VALUES (?, ?, ?, ?, ?, '', 0, ?)
    `).run(
      id,
      params.businessId,
      supName,
      String(params.payload.phone || ''),
      String(params.payload.category || 'General Wholesale'),
      now,
    );

    writeAuditLog(params.businessId, params.user, 'VOICE_SUPPLIER_CONFIRMED', 'supplier', id, `Added supplier ${supName}`);
    return {
      message: `Supplier ${supName} added successfully.`,
      result: { id, name: supName },
      undoToken: { entityType: 'supplier', entityId: id },
    };
  }

  if (params.actionType === 'ADD_PRODUCT') {
    const id = `prod-${crypto.randomUUID().slice(0, 10)}`;
    const prodName = String(params.payload.name || 'New Product').trim();
    const sku = `SKU-${Math.floor(1000 + Math.random() * 9000)}`;
    db.prepare(`
      INSERT INTO products (id, business_id, sku, name, category, unit, cost_price, selling_price, tax_rate, stock_qty, min_stock_level, is_active, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 1, ?)
    `).run(
      id,
      params.businessId,
      sku,
      prodName,
      String(params.payload.category || 'General'),
      String(params.payload.unit || 'pcs'),
      Number(params.payload.costPrice || 0),
      Number(params.payload.sellingPrice || 0),
      Number(params.payload.stockQty || 0),
      Number(params.payload.minStockLevel || 5),
      now,
    );

    writeAuditLog(params.businessId, params.user, 'VOICE_PRODUCT_CONFIRMED', 'product', id, `Added product ${prodName}`);
    return {
      message: `Product ${prodName} added to inventory.`,
      result: { id, name: prodName },
      undoToken: { entityType: 'product', entityId: id },
    };
  }

  if (params.actionType === 'ADJUST_STOCK') {
    const productId = String(params.payload.productId || '');
    const delta = Number(params.payload.deltaQty || 0);
    const reason = String(params.payload.reason || 'restock');
    const prod = db
      .prepare('SELECT id, name, stock_qty, unit FROM products WHERE id = ? AND business_id = ?')
      .get(productId, params.businessId) as { id: string; name: string; stock_qty: number; unit: string } | undefined;
    if (!prod) {
      throw new Error('Product not found for stock adjustment.');
    }
    const nextQty = Math.max(0, Number(prod.stock_qty) + delta);
    db.prepare('UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ?').run(nextQty, now, prod.id);
    db.prepare(`
      INSERT INTO inventory_movements (id, business_id, product_id, delta_qty, reason, reference_id, created_at)
      VALUES (?, ?, ?, ?, ?, '', ?)
    `).run(`mov-${crypto.randomUUID().slice(0, 10)}`, params.businessId, prod.id, delta, reason, now);

    writeAuditLog(
      params.businessId,
      params.user,
      'VOICE_STOCK_ADJUSTED',
      'product',
      prod.id,
      `${prod.name}: ${delta > 0 ? '+' : ''}${delta} -> ${nextQty}`,
    );

    return {
      message: `${prod.name} stock updated to ${nextQty} ${prod.unit}.`,
      result: { productId: prod.id, stockQty: nextQty },
    };
  }

  if (params.actionType === 'BOUTIQUE_ADD_VARIANT') {
    const id = `bv-${crypto.randomUUID().slice(0, 10)}`;
    const garmentName = String(params.payload.garmentName || 'Designer Kurti');
    db.prepare(`
      INSERT INTO boutique_variants (id, business_id, product_id, garment_name, size, color, fabric, price, stock_qty, customer_name, measurements_json, alteration_status, order_status)
      VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, '', '{}', 'none', 'catalogue')
    `).run(
      id,
      params.businessId,
      garmentName,
      String(params.payload.size || 'M'),
      String(params.payload.color || 'Royal Blue'),
      String(params.payload.fabric || 'Cotton Silk'),
      Number(params.payload.price || 1490),
      Number(params.payload.stockQty || 3),
    );

    writeAuditLog(
      params.businessId,
      params.user,
      'VOICE_BOUTIQUE_VARIANT_CONFIRMED',
      'boutique_variant',
      id,
      `${garmentName} (${params.payload.size})`,
    );

    return {
      message: `${garmentName} (Size ${params.payload.size}) added to Boutique Catalogue.`,
      result: { id, garmentName },
    };
  }

  if (params.actionType === 'CREATE_PURCHASE_ORDER') {
    const poId = `po-${crypto.randomUUID().slice(0, 10)}`;
    const supplierId = String(params.payload.supplierId || '');
    const totalAmount = Number(params.payload.totalAmount || 0);
    db.prepare(`
      INSERT INTO purchase_orders (id, business_id, supplier_id, items_json, total_amount, status, whatsapp_draft, created_at)
      VALUES (?, ?, ?, ?, ?, 'draft', ?, ?)
    `).run(
      poId,
      params.businessId,
      supplierId,
      JSON.stringify(params.payload.items || []),
      totalAmount,
      String(params.payload.whatsappDraft || ''),
      now,
    );

    writeAuditLog(
      params.businessId,
      params.user,
      'VOICE_PURCHASE_ORDER_CONFIRMED',
      'purchase_order',
      poId,
      `Draft PO ₹${totalAmount}`,
    );

    return {
      message: `Purchase order draft (${formatINR(totalAmount)}) saved with WhatsApp message ready for preview.`,
      result: { id: poId, totalAmount },
    };
  }

  if (params.actionType === 'ADD_FEEDBACK') {
    const id = `fb-${crypto.randomUUID().slice(0, 10)}`;
    const customerName = String(params.payload.customerName || 'Walk-in Customer').trim();
    const rating = Math.min(5, Math.max(1, Math.round(Number(params.payload.rating || 5))));
    const sentiment = String(params.payload.sentiment || deriveFeedbackSentiment(rating));
    const category = String(params.payload.category || 'store');
    const comment = String(params.payload.comment || '').trim() || 'Voice customer feedback';

    db.prepare(`
      INSERT INTO customer_feedback (id, business_id, customer_id, customer_name, rating, sentiment, category, comment, status, source, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', 'voice', ?)
    `).run(
      id,
      params.businessId,
      params.payload.customerId ? String(params.payload.customerId) : null,
      customerName,
      rating,
      sentiment,
      category,
      comment,
      now,
    );

    recordAgentActivity(
      params.businessId,
      params.workflowId,
      {
        agentId: 'crm',
        agentName: 'Customer Relationship Agent',
        status: 'completed',
        action: 'Saved Customer Feedback',
        outputSummary: `${customerName} · ${rating}/5 (${sentiment})`,
        durationMs: 14,
      },
      `Confirmed by ${params.user.name}`,
    );

    writeAuditLog(
      params.businessId,
      params.user,
      'VOICE_FEEDBACK_CONFIRMED',
      'feedback',
      id,
      `${customerName} · ${rating}/5 (${sentiment})`,
    );

    return {
      message: `Saved ${rating}-star ${sentiment} feedback from ${customerName}.`,
      result: { id, customerName, rating, sentiment, category, comment },
      undoToken: { entityType: 'feedback', entityId: id },
    };
  }

  if (params.actionType === 'SET_UPI_ID') {
    const upiId = String(params.payload.upiId || '').trim();
    if (!isValidUpiId(upiId)) {
      throw new Error('Invalid UPI ID format.');
    }
    db.prepare('UPDATE business_settings SET upi_id = ? WHERE business_id = ?').run(upiId, params.businessId);
    writeAuditLog(params.businessId, params.user, 'VOICE_UPI_ID_UPDATED', 'business', params.businessId, `Merchant UPI ID -> ${upiId}`);
    return {
      message: `Merchant UPI ID updated to ${upiId}.`,
      result: { upiId },
    };
  }

  throw new Error(`Unsupported confirmation action: ${params.actionType}`);
}

export async function runIndividualAgent(params: {
  businessId: string;
  user: AuthUser;
  agentId: AgentId;
  language: LanguageCode;
  customPrompt?: string;
}): Promise<{
  agentId: AgentId;
  agentName: string;
  aiMode: 'gemini' | 'deterministic';
  action: string;
  summary: string;
  spokenText: string;
  durationMs: number;
  data: Record<string, unknown>;
  orchestratorResponse?: OrchestratorResponse;
}> {
  const start = Date.now();
  const db = getDb();
  const workflowId = `wf-agent-${crypto.randomUUID().slice(0, 8)}`;
  const aiMode: 'gemini' | 'deterministic' = isGeminiConfigured() ? 'gemini' : 'deterministic';

  const biz = db.prepare('SELECT id, name, type FROM businesses WHERE id = ?').get(params.businessId) as
    | { id: string; name: string; type: string }
    | undefined;
  const bizName = biz?.name || 'Business';

  if (params.agentId === 'vani') {
    const sample = (params.customPrompt || '').trim() || 'Aaj ki total sales kitni hui?';
    const res = await runAgentOrchestrator({
      businessId: params.businessId,
      user: params.user,
      transcript: sample,
      language: params.language,
    });
    return {
      agentId: 'vani',
      agentName: 'Vani Voice Agent',
      aiMode: res.aiMode,
      action: `Voice NLU Parse (${res.intent})`,
      summary: res.displayText,
      spokenText: res.spokenText,
      durationMs: Math.max(15, Date.now() - start),
      data: { intent: res.intent, transcript: sample },
      orchestratorResponse: res,
    };
  }

  if (params.agentId === 'sales') {
    const custom = (params.customPrompt || '').trim();
    if (custom) {
      const res = await runAgentOrchestrator({
        businessId: params.businessId,
        user: params.user,
        transcript: custom,
        language: params.language,
      });
      const summary = getDashboardSummary(params.businessId, 7);
      return {
        agentId: 'sales',
        agentName: 'Vyapar Sales Agent',
        aiMode: res.aiMode,
        action: `Voice Sales Task (${res.intent})`,
        summary: res.displayText,
        spokenText: res.spokenText,
        durationMs: Math.max(18, Date.now() - start),
        data: {
          todaySales: summary.todaySales,
          todayTransactions: summary.todayTransactions,
          topProducts: summary.topProducts,
        },
        orchestratorResponse: res,
      };
    }

    const summary = getDashboardSummary(params.businessId, 7);
    const total7d = summary.salesTrend.reduce((s, d) => s + d.sales, 0);
    const topStr = summary.topProducts.slice(0, 3).map((p) => `${p.name} (${formatINR(p.revenue)})`).join(', ') || 'No sales yet';
    const action = 'Completed Sales & Billing Audit';
    const outputSummary = `Today: ${formatINR(summary.todaySales)} (${summary.todayTransactions} invoices) · 7d: ${formatINR(total7d)} · Top: ${topStr}`;
    const durationMs = Math.max(18, Date.now() - start);

    const step: AgentStepTrace = {
      agentId: 'sales',
      agentName: 'Vyapar Sales Agent',
      status: 'completed',
      action,
      outputSummary,
      durationMs,
    };
    recordAgentActivity(params.businessId, workflowId, step, `Sales audit for ${bizName}`);

    return {
      agentId: 'sales',
      agentName: 'Vyapar Sales Agent',
      aiMode,
      action,
      summary: outputSummary,
      spokenText: `${bizName}: Today's sales total ${formatINR(summary.todaySales)} across ${summary.todayTransactions} invoices. Top items: ${topStr}.`,
      durationMs,
      data: { todaySales: summary.todaySales, todayTransactions: summary.todayTransactions, topProducts: summary.topProducts },
    };
  }

  if (params.agentId === 'udhar') {
    const summary = getDashboardSummary(params.businessId, 30);
    const custRows = db
      .prepare('SELECT * FROM customers WHERE business_id = ? ORDER BY outstanding_balance DESC')
      .all(params.businessId) as Record<string, unknown>[];
    const customers = custRows.map(mapCustomerRow);
    const custom = (params.customPrompt || '').trim();
    if (custom) {
      const res = await runAgentOrchestrator({
        businessId: params.businessId,
        user: params.user,
        transcript: custom,
        language: params.language,
      });
      return {
        agentId: 'udhar',
        agentName: 'Udhar Credit Agent',
        aiMode: res.aiMode,
        action: `Voice Credit Action (${res.intent})`,
        summary: res.displayText,
        spokenText: res.spokenText,
        durationMs: Math.max(16, Date.now() - start),
        data: {
          outstandingUdhaar: summary.outstandingUdhaar,
          customers,
          overdueCustomers: summary.overdueCustomers,
        },
        orchestratorResponse: res,
      };
    }

    const activeCreditCusts = customers.filter((c) => c.outstandingBalance > 0);
    const overLimit = customers.filter((c) => c.outstandingBalance > c.creditLimit);
    const topBorrower = activeCreditCusts[0];
    const action = 'Completed Udhaar Risk Audit';
    const outputSummary = `${activeCreditCusts.length} active credit accounts totaling ${formatINR(summary.outstandingUdhaar)}${topBorrower ? ` · Highest: ${topBorrower.name} (${formatINR(topBorrower.outstandingBalance)})` : ''}${overLimit.length > 0 ? ` · ${overLimit.length} over limit` : ''}`;
    const durationMs = Math.max(16, Date.now() - start);

    const step: AgentStepTrace = {
      agentId: 'udhar',
      agentName: 'Udhar Credit Agent',
      status: 'completed',
      action,
      outputSummary,
      durationMs,
    };
    recordAgentActivity(params.businessId, workflowId, step, `Credit ledger scan for ${bizName}`);

    return {
      agentId: 'udhar',
      agentName: 'Udhar Credit Agent',
      aiMode,
      action,
      summary: outputSummary,
      spokenText: `Total udhaar receivable is ${formatINR(summary.outstandingUdhaar)} across ${activeCreditCusts.length} customers.${topBorrower ? ` Highest due is ${topBorrower.name} at ${formatINR(topBorrower.outstandingBalance)}.` : ''}`,
      durationMs,
      data: { outstandingUdhaar: summary.outstandingUdhaar, activeCreditCount: activeCreditCusts.length, overdueCustomers: summary.overdueCustomers, customers },
    };
  }

  if (params.agentId === 'stock') {
    const recs = getReorderIntelForBusiness(params.businessId);
    const prodCount = (db.prepare('SELECT COUNT(*) as c FROM products WHERE business_id = ? AND is_active = 1').get(params.businessId) as { c: number }).c;
    const custom = (params.customPrompt || '').trim();
    if (custom) {
      const res = await runAgentOrchestrator({
        businessId: params.businessId,
        user: params.user,
        transcript: custom,
        language: params.language,
      });
      return {
        agentId: 'stock',
        agentName: 'Stock Intelligence Agent',
        aiMode: res.aiMode,
        action: `Voice Inventory Action (${res.intent})`,
        summary: res.displayText,
        spokenText: res.spokenText,
        durationMs: Math.max(22, Date.now() - start),
        data: { totalSkus: prodCount, recommendations: recs },
        orchestratorResponse: res,
      };
    }

    const critical = recs.filter((r) => r.urgency === 'critical' || r.urgency === 'high');
    const action = 'Completed Stock Velocity Scan';
    const outputSummary =
      recs.length > 0
        ? `Scanned ${prodCount} SKUs: ${recs.length} need reorder (${critical.length} urgent). Priority: ${recs.slice(0, 3).map((r) => `${r.productName} (+${r.suggestedOrderQty})`).join(', ')}`
        : `Scanned ${prodCount} active SKUs: all stock levels healthy.`;
    const durationMs = Math.max(22, Date.now() - start);

    const step: AgentStepTrace = {
      agentId: 'stock',
      agentName: 'Stock Intelligence Agent',
      status: 'completed',
      action,
      outputSummary,
      durationMs,
    };
    recordAgentActivity(params.businessId, workflowId, step, `Inventory scan for ${bizName}`);

    return {
      agentId: 'stock',
      agentName: 'Stock Intelligence Agent',
      aiMode,
      action,
      summary: outputSummary,
      spokenText: recs.length > 0 ? `${recs.length} items are below minimum threshold. Top priority is ${recs[0].productName}, reorder ${recs[0].suggestedOrderQty} units.` : `All ${prodCount} products are sufficiently stocked.`,
      durationMs,
      data: { totalSkus: prodCount, recommendations: recs },
    };
  }

  if (params.agentId === 'finance') {
    const summary = getDashboardSummary(params.businessId, 30);
    const settings = db.prepare('SELECT daily_purchase_budget FROM business_settings WHERE business_id = ?').get(params.businessId) as
      | { daily_purchase_budget: number }
      | undefined;
    const budget = settings?.daily_purchase_budget ?? 15000;
    const custom = (params.customPrompt || '').trim();
    if (custom) {
      const res = await runAgentOrchestrator({
        businessId: params.businessId,
        user: params.user,
        transcript: custom,
        language: params.language,
      });
      return {
        agentId: 'finance',
        agentName: 'Finance Intelligence Agent',
        aiMode: res.aiMode,
        action: `Voice Finance Task (${res.intent})`,
        summary: res.displayText,
        spokenText: res.spokenText,
        durationMs: Math.max(20, Date.now() - start),
        data: {
          monthlyRevenue: summary.monthlyRevenue,
          totalExpenses: summary.totalExpenses,
          estimatedProfit: summary.estimatedProfit,
          paymentDistribution: summary.paymentDistribution,
          budget,
        },
        orchestratorResponse: res,
      };
    }

    const action = 'Completed Financial Reconciliation';
    const outputSummary = `30d Revenue: ${formatINR(summary.monthlyRevenue)} · Expenses: ${formatINR(summary.totalExpenses)} · Net Profit: ${formatINR(summary.estimatedProfit)} · Daily PO Budget: ${formatINR(budget)}`;
    const durationMs = Math.max(20, Date.now() - start);

    const step: AgentStepTrace = {
      agentId: 'finance',
      agentName: 'Finance Intelligence Agent',
      status: 'completed',
      action,
      outputSummary,
      durationMs,
    };
    recordAgentActivity(params.businessId, workflowId, step, `Financial check for ${bizName}`);

    return {
      agentId: 'finance',
      agentName: 'Finance Intelligence Agent',
      aiMode,
      action,
      summary: outputSummary,
      spokenText: `30-day revenue is ${formatINR(summary.monthlyRevenue)}, expenses ${formatINR(summary.totalExpenses)}, and estimated net profit is ${formatINR(summary.estimatedProfit)}.`,
      durationMs,
      data: { monthlyRevenue: summary.monthlyRevenue, totalExpenses: summary.totalExpenses, estimatedProfit: summary.estimatedProfit, paymentDistribution: summary.paymentDistribution, budget },
    };
  }

  if (params.agentId === 'crm') {
    const custRows = db
      .prepare('SELECT * FROM customers WHERE business_id = ? ORDER BY outstanding_balance DESC, total_spent DESC')
      .all(params.businessId) as Record<string, unknown>[];
    const customers = custRows.map(mapCustomerRow);
    const vipCount = customers.filter((c) => c.segment === 'vip').length;
    const atRiskCount = customers.filter((c) => c.segment === 'at_risk').length;
    const custom = (params.customPrompt || '').trim();
    const matchedCustomer = custom
      ? customers.find((c) => custom.toLowerCase().includes(c.name.split(' ')[0].toLowerCase()) || custom.toLowerCase().includes(c.name.toLowerCase()))
      : undefined;
    const targetCustomer = matchedCustomer || customers.find((c) => c.outstandingBalance > 0) || customers[0];

    let draftReminder = `Namaste! Thank you for shopping at ${bizName}. All customer accounts are up to date.`;
    if (custom && /thank|dhanyavaad|vip|offer|festival|discount/i.test(custom) && targetCustomer) {
      draftReminder = `Namaste ${targetCustomer.name} ji! ${bizName} ki taraf se aapke lagatar bharose ke liye dil se dhanyavaad. Aap hamare valued VIP customer hain — is week special store offers ke liye zaroor padharein!`;
    } else if (targetCustomer && targetCustomer.outstandingBalance > 0) {
      draftReminder = `Namaste ${targetCustomer.name} ji, ${bizName} ki taraf se vinamra yaad-dilaani: aapka ${formatINR(targetCustomer.outstandingBalance)} udhaar balance pending hai. Kripya suvidha anusaar UPI ya cash se settle karein. Dhanyavaad!`;
    } else if (targetCustomer) {
      draftReminder = `Namaste ${targetCustomer.name} ji, ${bizName} ki taraf se namaskar! Aapka khata bilkul clear hai. Naye arrivals aur fresh stock ke liye store zaroor visit karein.`;
    }

    const action = custom ? `Voice CRM Draft for ${targetCustomer?.name || 'Customers'}` : 'Drafted Customer Retention & Reminders';
    const outputSummary = `${customers.length} customers (${vipCount} VIP, ${atRiskCount} At-Risk)${targetCustomer ? ` · Drafted message for ${targetCustomer.name}${targetCustomer.outstandingBalance > 0 ? ` (${formatINR(targetCustomer.outstandingBalance)} due)` : ''}` : ''}`;
    const durationMs = Math.max(19, Date.now() - start);

    const step: AgentStepTrace = {
      agentId: 'crm',
      agentName: 'Customer Relationship Agent',
      status: 'completed',
      action,
      outputSummary,
      durationMs,
    };
    recordAgentActivity(params.businessId, workflowId, step, custom || `CRM check for ${bizName}`);

    return {
      agentId: 'crm',
      agentName: 'Customer Relationship Agent',
      aiMode,
      action,
      summary: outputSummary,
      spokenText: draftReminder,
      durationMs,
      data: {
        totalCustomers: customers.length,
        vipCount,
        atRiskCount,
        draftReminder,
        selectedCustomer: targetCustomer || null,
        customers,
      },
    };
  }

  // strategy agent
  const res = await runAgentOrchestrator({
    businessId: params.businessId,
    user: params.user,
    transcript: (params.customPrompt || '').trim() || 'Give me today complete business health summary and priority action plan',
    language: params.language,
    skipGeminiNlu: true,
  });
  return {
    agentId: 'strategy',
    agentName: 'Business Strategy Agent',
    aiMode: res.aiMode,
    action: 'Generated Executive Strategy Plan',
    summary: res.displayText,
    spokenText: res.spokenText,
    durationMs: Math.max(25, Date.now() - start),
    data: (res.data as Record<string, unknown>) || {},
    orchestratorResponse: res,
  };
}

export async function runAllSevenAgentsSweep(params: {
  businessId: string;
  user: AuthUser;
  language: LanguageCode;
}): Promise<{
  workflowId: string;
  aiMode: 'gemini' | 'deterministic';
  totalDurationMs: number;
  results: Awaited<ReturnType<typeof runIndividualAgent>>[];
}> {
  const startAll = Date.now();
  const workflowId = `wf-sweep-${crypto.randomUUID().slice(0, 8)}`;
  const order: AgentId[] = ['vani', 'sales', 'udhar', 'stock', 'finance', 'crm', 'strategy'];
  const results: Awaited<ReturnType<typeof runIndividualAgent>>[] = [];

  for (const id of order) {
    const res = await runIndividualAgent({
      businessId: params.businessId,
      user: params.user,
      agentId: id,
      language: params.language,
    });
    results.push(res);
  }

  return {
    workflowId,
    aiMode: isGeminiConfigured() ? 'gemini' : 'deterministic',
    totalDurationMs: Math.max(40, Date.now() - startAll),
    results,
  };
}

