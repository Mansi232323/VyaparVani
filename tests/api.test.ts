import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';

const tempDbPath = path.join(os.tmpdir(), `vyaparvani-test-${Date.now()}.db`);
process.env.DATABASE_PATH = tempDbPath;
delete process.env.GEMINI_API_KEY; // Test missing API key fallback explicitly

import { createApp } from '../server';
import { closeDb } from '../server/db/database';

let server: Server;
let baseUrl = '';

test.before(async () => {
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr !== 'string') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  closeDb();
  if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
});

async function api(route: string, options: RequestInit & { token?: string } = {}) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, { ...options, headers });
  const data = await res.json();
  return { status: res.status, data };
}

test('health endpoint, user registration, business creation, and isolation', async () => {
  const health = await api('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'ok');

  // Register User A with a Kirana business
  const regA = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Meera Nair',
      email: 'meera@test.in',
      password: 'Password123',
      businessName: 'Nair Provision Store',
      businessType: 'kirana',
    }),
  });
  assert.equal(regA.status, 201);
  const tokenA = regA.data.token as string;
  const bizA = regA.data.defaultBusinessId as string;
  assert.ok(tokenA && bizA);

  // Register User B
  const regB = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Kiran Rao',
      email: 'kiran@test.in',
      password: 'Password123',
      businessName: 'Rao Electronics',
      businessType: 'retail',
    }),
  });
  assert.equal(regB.status, 201);
  const tokenB = regB.data.token as string;

  // User B must be blocked from User A's business
  const forbidden = await api(`/api/dashboard?businessId=${bizA}`, { token: tokenB });
  assert.equal(forbidden.status, 403);
});

test('product creation, sale split validation, inventory reduction, credit ledger, and offline sync', async () => {
  const login = await api('/api/auth/demo', { method: 'POST' });
  assert.equal(login.status, 200);
  const token = login.data.token as string;
  const bizId = 'biz-kirana-demo';

  // 1. Create product
  const prodRes = await api(`/api/products?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      name: 'Test Organic Jaggery 1kg',
      category: 'Staples',
      unit: 'packet',
      costPrice: 60,
      sellingPrice: 80,
      stockQty: 10,
      minStockLevel: 8,
    }),
  });
  assert.equal(prodRes.status, 201);
  const prodId = prodRes.data.product.id as string;

  // 2. Reject mismatched split payment
  const badSale = await api(`/api/sales?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      items: [{ productId: prodId, productName: 'Test Organic Jaggery 1kg', quantity: 2, unitPrice: 80, lineTotal: 160 }],
      discount: 0,
      payments: { cash: 50, upi: 50, card: 0, credit: 0 },
    }),
  });
  assert.equal(badSale.status, 400);

  // 3. Record valid split sale (3 qty -> stock drops from 10 to 7 <= min 8 -> low stock alert!)
  const goodSale = await api(`/api/sales?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      customerId: 'cust-k1',
      items: [{ productId: prodId, productName: 'Test Organic Jaggery 1kg', quantity: 3, unitPrice: 80, lineTotal: 240 }],
      discount: 0,
      payments: { cash: 140, upi: 100, card: 0, credit: 0 },
    }),
  });
  assert.equal(goodSale.status, 201);
  assert.ok(goodSale.data.lowStockTriggered.includes('Test Organic Jaggery 1kg'));

  const invAfter = await api(`/api/inventory?businessId=${bizId}`, { token });
  const updatedProd = invAfter.data.products.find((p: { id: string }) => p.id === prodId);
  assert.equal(updatedProd.stockQty, 7);

  // 4. Voice command requires confirmation before mutating credit ledger, then confirms & updates balance
  const voiceCmd = await api(`/api/voice/command?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      transcript: 'Ramesh ne 500 rupaye ka samaan udhaar liya',
      language: 'hinglish',
    }),
  });
  assert.equal(voiceCmd.status, 200);
  assert.equal(voiceCmd.data.aiMode, 'deterministic');
  assert.equal(voiceCmd.data.requiresConfirmation, true);
  assert.equal(voiceCmd.data.pendingAction.actionType, 'ADD_CREDIT');

  const prevBal = Number(voiceCmd.data.pendingAction.payload.previousBalance);

  const confirmRes = await api(`/api/agents/confirm?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      workflowId: voiceCmd.data.workflowId,
      actionType: voiceCmd.data.pendingAction.actionType,
      payload: voiceCmd.data.pendingAction.payload,
    }),
  });
  assert.equal(confirmRes.status, 200);
  assert.equal(confirmRes.data.result.newBalance, prevBal + 500);

  // 5. Offline queue sync idempotency
  const txId = `offline-${Date.now()}`;
  const sync1 = await api(`/api/sync?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      transactions: [
        {
          clientTxId: txId,
          kind: 'expense',
          body: { category: 'Transport', description: 'Offline auto fare', amount: 120, paymentMethod: 'cash' },
        },
      ],
    }),
  });
  assert.equal(sync1.status, 200);
  assert.deepEqual(sync1.data.synced, [txId]);

  const sync2 = await api(`/api/sync?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      transactions: [
        {
          clientTxId: txId,
          kind: 'expense',
          body: { category: 'Transport', description: 'Offline auto fare', amount: 120, paymentMethod: 'cash' },
        },
      ],
    }),
  });
  assert.equal(sync2.status, 200);
  assert.deepEqual(sync2.data.skippedDuplicates, [txId]);
});

test('auth session gate, operator role registration, individual agents, and 7-agent sweep', async () => {
  const unauthSession = await api('/api/auth/session');
  assert.equal(unauthSession.status, 200);
  assert.equal(unauthSession.data.authenticated, false);

  // Credential login using seeded demo owner
  const login = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'arjun@vyaparvani.in', password: 'Demo@1234' }),
  });
  assert.equal(login.status, 200);
  const token = login.data.token as string;
  assert.equal(login.data.user.role, 'owner');

  const authSession = await api('/api/auth/session', { token });
  assert.equal(authSession.status, 200);
  assert.equal(authSession.data.authenticated, true);
  assert.equal(authSession.data.user.email, 'arjun@vyaparvani.in');

  // Register a store manager operator
  const mgrReg = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Anita Deshmukh',
      email: 'anita.mgr@test.in',
      password: 'Password123',
      role: 'manager',
      businessName: 'Deshmukh General Store',
      businessType: 'kirana',
    }),
  });
  assert.equal(mgrReg.status, 201);
  assert.equal(mgrReg.data.user.role, 'manager');

  // Run individual Stock Intelligence Agent on demo kirana
  const bizId = 'biz-kirana-demo';
  const stockRun = await api(`/api/agents/run-agent?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({ agentId: 'stock', language: 'hinglish' }),
  });
  assert.equal(stockRun.status, 200);
  assert.equal(stockRun.data.agentId, 'stock');
  assert.ok(stockRun.data.summary.includes('SKUs'));

  // Run full 7-agent sweep
  const sweep = await api(`/api/agents/run-all?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({ language: 'hinglish' }),
  });
  assert.equal(sweep.status, 200);
  assert.equal(sweep.data.results.length, 7);

  // Verify enriched agent status shows run counts and last output
  const status = await api(`/api/agents/status?businessId=${bizId}`, { token });
  assert.equal(status.status, 200);
  assert.equal(status.data.agents.length, 7);
  for (const ag of status.data.agents) {
    assert.ok(ag.runCount >= 1, `Expected ${ag.id} runCount >= 1`);
    assert.ok(ag.lastOutput, `Expected ${ag.id} lastOutput to be populated`);
  }

  // Verify prompt-aware individual agent endpoints (CRM & Udhar)
  const crmPromptRun = await api(`/api/agents/run-agent?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      agentId: 'crm',
      language: 'hinglish',
      prompt: 'Vikram ke liye payment reminder message banao',
    }),
  });
  assert.equal(crmPromptRun.status, 200);
  assert.ok(String(crmPromptRun.data.data.draftReminder).includes('Vikram'));

  const udharPromptRun = await api(`/api/agents/run-agent?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      agentId: 'udhar',
      language: 'hinglish',
      prompt: 'Ramesh ne 250 rupaye ka samaan udhaar liya',
    }),
  });
  assert.equal(udharPromptRun.status, 200);
  assert.equal(udharPromptRun.data.orchestratorResponse.requiresConfirmation, true);
  assert.equal(udharPromptRun.data.orchestratorResponse.pendingAction.actionType, 'ADD_CREDIT');
});

test('voice registration parser endpoint extracts fields and registers new merchant store', async () => {
  const parseRes = await api('/api/auth/voice-register-parse', {
    method: 'POST',
    body: JSON.stringify({
      transcript: 'Mera naam Vikram Joshi hai, meri dukaan Joshi Hardware Store hai, main owner hoon, phone 9876543210, email vikram at joshi dot in, password Vikram123',
      language: 'hinglish',
      step: 'full',
    }),
  });
  assert.equal(parseRes.status, 200);
  assert.equal(parseRes.data.parsed.name, 'Vikram Joshi');
  assert.equal(parseRes.data.parsed.businessName, 'Joshi Hardware Store');
  assert.equal(parseRes.data.parsed.phone, '9876543210');
  assert.equal(parseRes.data.parsed.email, 'vikram@joshi.in');
  assert.equal(parseRes.data.parsed.role, 'owner');
  assert.equal(parseRes.data.parsed.password, 'Vikram123');

  const regRes = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(parseRes.data.parsed),
  });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.data.user.name, 'Vikram Joshi');
  assert.equal(regRes.data.user.email, 'vikram@joshi.in');
  assert.ok(regRes.data.defaultBusinessId);
});

test('voice and text orchestration supports adding customers, suppliers, stock restock, WhatsApp draft, invoice lookup, and undo', async () => {
  const login = await api('/api/auth/demo', { method: 'POST' });
  assert.equal(login.status, 200);
  const token = login.data.token as string;
  const bizId = 'biz-kirana-demo';

  // 1. Add VIP customer via voice/text + confirm + undo
  const custCmd = await api(`/api/voice/command?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      transcript: 'Add VIP customer Meena Gupta phone 9811223344 limit 15000',
      language: 'hinglish',
    }),
  });
  assert.equal(custCmd.status, 200);
  assert.equal(custCmd.data.intent, 'ADD_CUSTOMER');
  assert.equal(custCmd.data.requiresConfirmation, true);

  const custConfirm = await api(`/api/agents/confirm?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      workflowId: custCmd.data.workflowId,
      actionType: custCmd.data.pendingAction.actionType,
      payload: custCmd.data.pendingAction.payload,
    }),
  });
  assert.equal(custConfirm.status, 200);
  assert.equal(custConfirm.data.undoToken.entityType, 'customer');

  const custList1 = await api(`/api/customers?businessId=${bizId}`, { token });
  assert.ok(custList1.data.customers.some((c: { name: string }) => c.name === 'Meena Gupta'));

  const undoCust = await api(`/api/agents/undo?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify(custConfirm.data.undoToken),
  });
  assert.equal(undoCust.status, 200);

  const custList2 = await api(`/api/customers?businessId=${bizId}`, { token });
  assert.ok(!custList2.data.customers.some((c: { name: string }) => c.name === 'Meena Gupta'));

  // 2. Add supplier via voice/text + confirm
  const supCmd = await api(`/api/voice/command?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      transcript: 'Add supplier Sharma Distributors phone 9811002233',
      language: 'hinglish',
    }),
  });
  assert.equal(supCmd.status, 200);
  assert.equal(supCmd.data.intent, 'ADD_SUPPLIER');

  const supConfirm = await api(`/api/agents/confirm?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      workflowId: supCmd.data.workflowId,
      actionType: supCmd.data.pendingAction.actionType,
      payload: supCmd.data.pendingAction.payload,
    }),
  });
  assert.equal(supConfirm.status, 200);
  const supList = await api(`/api/suppliers?businessId=${bizId}`, { token });
  assert.ok(supList.data.suppliers.some((s: { name: string }) => s.name === 'Sharma Distributors'));

  // 3. Restock inventory via voice/text + confirm
  const invBefore = await api(`/api/inventory?businessId=${bizId}`, { token });
  const milkBefore = invBefore.data.products.find((p: { name: string }) => p.name.toLowerCase().includes('milk'));
  assert.ok(milkBefore);

  const restockCmd = await api(`/api/voice/command?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      transcript: 'Restock 15 Amul Taaza Milk',
      language: 'hinglish',
    }),
  });
  assert.equal(restockCmd.status, 200);
  assert.equal(restockCmd.data.intent, 'ADJUST_STOCK');

  const restockConfirm = await api(`/api/agents/confirm?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      workflowId: restockCmd.data.workflowId,
      actionType: restockCmd.data.pendingAction.actionType,
      payload: restockCmd.data.pendingAction.payload,
    }),
  });
  assert.equal(restockConfirm.status, 200);
  assert.equal(restockConfirm.data.result.stockQty, milkBefore.stockQty + 15);

  // 4. WhatsApp draft & Invoice lookup
  const waCmd = await api(`/api/voice/command?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      transcript: 'Draft WhatsApp reminder for Ramesh',
      language: 'hinglish',
    }),
  });
  assert.equal(waCmd.status, 200);
  assert.equal(waCmd.data.intent, 'DRAFT_WHATSAPP');
  assert.ok(String(waCmd.data.data.whatsappDraft).includes('Ramesh'));

  const invCmd = await api(`/api/voice/command?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      transcript: 'Ramesh ka invoice dikhao',
      language: 'hinglish',
    }),
  });
  assert.equal(invCmd.status, 200);
  assert.equal(invCmd.data.intent, 'QUERY_INVOICES');
  assert.ok(invCmd.data.data.matchedSale?.invoiceNo);
});

test('customer feedback CRUD, voice feedback confirmation + undo, UPI QR voice generation, and UPI payment confirmation', async () => {
  const login = await api('/api/auth/demo', { method: 'POST' });
  assert.equal(login.status, 200);
  const token = login.data.token as string;
  const bizId = 'biz-kirana-demo';

  // 1. Seeded feedback exists + business has upiId
  const bizRes = await api('/api/businesses', { token });
  const kirana = bizRes.data.businesses.find((b: { id: string }) => b.id === bizId);
  assert.equal(kirana.upiId, 'sharmakirna@okaxis');

  const fbInitial = await api(`/api/feedback?businessId=${bizId}`, { token });
  assert.equal(fbInitial.status, 200);
  assert.ok(fbInitial.data.feedback.length >= 4);

  // 2. Manual feedback creation + status toggle
  const fbCreate = await api(`/api/feedback?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      customerId: 'cust-k2',
      rating: 4,
      category: 'delivery',
      comment: 'Morning delivery arrived cleanly packed.',
    }),
  });
  assert.equal(fbCreate.status, 201);
  assert.equal(fbCreate.data.feedback.sentiment, 'positive');
  const createdFbId = fbCreate.data.feedback.id as string;

  const fbResolve = await api(`/api/feedback/${createdFbId}?businessId=${bizId}`, {
    method: 'PUT',
    token,
    body: JSON.stringify({ status: 'resolved' }),
  });
  assert.equal(fbResolve.status, 200);
  assert.equal(fbResolve.data.status, 'resolved');

  // 3. Voice feedback logging -> confirm -> undo
  const fbVoice = await api(`/api/voice/command?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      transcript: 'Ramesh ne 5 star positive feedback diya: quick UPI checkout',
      language: 'hinglish',
    }),
  });
  assert.equal(fbVoice.status, 200);
  assert.equal(fbVoice.data.intent, 'ADD_FEEDBACK');
  assert.equal(fbVoice.data.requiresConfirmation, true);

  const fbConfirm = await api(`/api/agents/confirm?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      workflowId: fbVoice.data.workflowId,
      actionType: fbVoice.data.pendingAction.actionType,
      payload: fbVoice.data.pendingAction.payload,
    }),
  });
  assert.equal(fbConfirm.status, 200);
  assert.equal(fbConfirm.data.undoToken.entityType, 'feedback');

  const undoFb = await api(`/api/agents/undo?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify(fbConfirm.data.undoToken),
  });
  assert.equal(undoFb.status, 200);

  // 4. Voice UPI QR generation & Mark UPI payment received
  const qrCmd = await api(`/api/voice/command?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      transcript: 'Generate 450 rupaye UPI QR for Ramesh',
      language: 'hinglish',
    }),
  });
  assert.equal(qrCmd.status, 200);
  assert.equal(qrCmd.data.intent, 'GENERATE_UPI_QR');
  assert.equal(qrCmd.data.data.amount, 450);
  assert.ok(String(qrCmd.data.data.upiUri).includes('pa=sharmakirna%40okaxis'));
  assert.ok(String(qrCmd.data.data.upiUri).includes('am=450'));

  const markPaid = await api(`/api/upi/mark-paid?businessId=${bizId}`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      mode: 'sale',
      amount: 450,
      customerId: 'cust-k1',
      customerName: 'Ramesh Kumar',
      note: 'UPI QR Sale',
    }),
  });
  assert.equal(markPaid.status, 201);
  assert.equal(markPaid.data.sale.payments.upi, 450);
});



