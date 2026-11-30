import crypto from 'node:crypto';
import { Router } from 'express';
import { assertBusinessOwnership, requireAuth, writeAuditLog, type AuthenticatedRequest } from '../auth/auth';
import { getDb, withTransaction } from '../db/database';
import {
  confirmPendingVoiceAction,
  isGeminiConfigured,
  runAgentOrchestrator,
  runAllSevenAgentsSweep,
  runIndividualAgent,
  SEVEN_AGENTS,
} from '../agents/orchestrator';
import {
  createCreditOrRepaymentTransaction,
  createSaleTransaction,
  getDashboardSummary,
  getSalesForBusiness,
} from '../services/businessService';
import type { AgentId, LanguageCode } from '../../src/types/index';

export const intelligenceRouter = Router();
intelligenceRouter.use(requireAuth);

function guardBusiness(req: AuthenticatedRequest, res: import('express').Response): string | null {
  const businessId = String(
    (req.query.businessId as string) ||
      (req.headers['x-business-id'] as string) ||
      (req.body?.businessId as string) ||
      '',
  );
  if (!businessId) {
    res.status(400).json({ error: 'businessId is required.' });
    return null;
  }
  const check = assertBusinessOwnership(req.user!.id, businessId);
  if (!check.ok) {
    res.status(check.status).json({ error: check.error });
    return null;
  }
  return businessId;
}

// VOICE & 7-AGENT ORCHESTRATION
intelligenceRouter.post('/voice/command', async (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const { transcript, language } = req.body || {};
  if (!transcript || !String(transcript).trim()) {
    res.status(400).json({ error: 'Voice transcript or command text is required.' });
    return;
  }

  try {
    const result = await runAgentOrchestrator({
      businessId,
      user: req.user!,
      transcript: String(transcript).trim(),
      language: (language as LanguageCode) || 'hinglish',
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Agent execution error' });
  }
});

intelligenceRouter.post('/agents/execute', async (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const { prompt, language } = req.body || {};
  if (!prompt || !String(prompt).trim()) {
    res.status(400).json({ error: 'Prompt is required.' });
    return;
  }
  try {
    const result = await runAgentOrchestrator({
      businessId,
      user: req.user!,
      transcript: String(prompt).trim(),
      language: (language as LanguageCode) || 'hinglish',
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Agent orchestration error' });
  }
});

intelligenceRouter.post('/agents/confirm', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const { workflowId, actionType, payload } = req.body || {};
  if (!actionType || !payload) {
    res.status(400).json({ error: 'actionType and payload are required to confirm.' });
    return;
  }
  try {
    const outcome = confirmPendingVoiceAction({
      businessId,
      user: req.user!,
      workflowId: String(workflowId || `wf-${Date.now()}`),
      actionType: String(actionType),
      payload,
    });
    res.json(outcome);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Confirmation failed.' });
  }
});

intelligenceRouter.post('/agents/undo', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const { entityType, entityId } = req.body || {};
  if (!entityType || !entityId) {
    res.status(400).json({ error: 'entityType and entityId are required.' });
    return;
  }
  const db = getDb();
  try {
    withTransaction(db, () => {
      if (entityType === 'credit_ledger') {
        const entry = db
          .prepare('SELECT * FROM credit_ledger WHERE id = ? AND business_id = ?')
          .get(String(entityId), businessId) as
          | { id: string; customer_id: string; entry_type: string; amount: number }
          | undefined;
        if (!entry) throw new Error('Credit entry not found.');
        const delta = entry.entry_type === 'credit_given' ? -Number(entry.amount) : Number(entry.amount);
        db.prepare('UPDATE customers SET outstanding_balance = MAX(0, outstanding_balance + ?) WHERE id = ?').run(
          delta,
          entry.customer_id,
        );
        db.prepare('DELETE FROM payments WHERE credit_id = ?').run(entry.id);
        db.prepare('DELETE FROM credit_ledger WHERE id = ?').run(entry.id);
      } else if (entityType === 'expense') {
        const exp = db
          .prepare('SELECT id FROM expenses WHERE id = ? AND business_id = ?')
          .get(String(entityId), businessId);
        if (!exp) throw new Error('Expense not found.');
        db.prepare('DELETE FROM expenses WHERE id = ?').run(String(entityId));
      } else if (entityType === 'customer') {
        const cust = db
          .prepare('SELECT id FROM customers WHERE id = ? AND business_id = ?')
          .get(String(entityId), businessId);
        if (!cust) throw new Error('Customer not found.');
        db.prepare('DELETE FROM customers WHERE id = ?').run(String(entityId));
      } else if (entityType === 'supplier') {
        const sup = db
          .prepare('SELECT id FROM suppliers WHERE id = ? AND business_id = ?')
          .get(String(entityId), businessId);
        if (!sup) throw new Error('Supplier not found.');
        db.prepare('DELETE FROM suppliers WHERE id = ?').run(String(entityId));
      } else if (entityType === 'product') {
        const prod = db
          .prepare('SELECT id FROM products WHERE id = ? AND business_id = ?')
          .get(String(entityId), businessId);
        if (!prod) throw new Error('Product not found.');
        db.prepare('DELETE FROM products WHERE id = ?').run(String(entityId));
      } else if (entityType === 'feedback') {
        const fb = db
          .prepare('SELECT id FROM customer_feedback WHERE id = ? AND business_id = ?')
          .get(String(entityId), businessId);
        if (!fb) throw new Error('Feedback entry not found.');
        db.prepare('DELETE FROM customer_feedback WHERE id = ?').run(String(entityId));
      } else {
        throw new Error('Undo is supported for recent credit, expense, customer, supplier, product, and feedback entries.');
      }
      writeAuditLog(businessId, req.user!, 'VOICE_ACTION_UNDONE', String(entityType), String(entityId), 'Reverted recent voice action');
    });
    res.json({ ok: true, message: 'Previous action reverted safely.' });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to undo action.' });
  }
});

intelligenceRouter.post('/agents/run-agent', async (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const { agentId, prompt, language } = req.body || {};
  const allowedAgents = new Set(['vani', 'sales', 'udhar', 'stock', 'finance', 'crm', 'strategy']);
  if (!agentId || !allowedAgents.has(String(agentId))) {
    res.status(400).json({ error: 'Valid agentId is required.' });
    return;
  }
  try {
    const result = await runIndividualAgent({
      businessId,
      user: req.user!,
      agentId: String(agentId) as AgentId,
      language: (language as LanguageCode) || 'hinglish',
      customPrompt: prompt ? String(prompt) : undefined,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Agent run failed.' });
  }
});

intelligenceRouter.post('/agents/run-all', async (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const { language } = req.body || {};
  try {
    const sweep = await runAllSevenAgentsSweep({
      businessId,
      user: req.user!,
      language: (language as LanguageCode) || 'hinglish',
    });
    res.json(sweep);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Seven-agent sweep failed.' });
  }
});

intelligenceRouter.get('/agents/status', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const db = getDb();
  const activities = db
    .prepare('SELECT * FROM agent_activities WHERE business_id = ? ORDER BY created_at DESC LIMIT 60')
    .all(businessId) as Record<string, unknown>[];

  const mappedActivities = activities.map((a) => ({
    id: String(a.id),
    businessId: String(a.business_id),
    workflowId: String(a.workflow_id),
    agentId: String(a.agent_id),
    agentName: String(a.agent_name),
    action: String(a.action),
    inputSummary: String(a.input_summary || ''),
    outputSummary: String(a.output_summary || ''),
    status: String(a.status),
    durationMs: Number(a.duration_ms),
    createdAt: String(a.created_at),
  }));

  const countRows = db
    .prepare('SELECT agent_id, COUNT(*) as run_count FROM agent_activities WHERE business_id = ? GROUP BY agent_id')
    .all(businessId) as { agent_id: string; run_count: number }[];
  const countsMap = new Map(countRows.map((r) => [r.agent_id, Number(r.run_count)]));

  const enrichedAgents = SEVEN_AGENTS.map((ag) => {
    const latest = mappedActivities.find((a) => a.agentId === ag.id);
    return {
      ...ag,
      status: latest ? (latest.status === 'awaiting_confirmation' ? 'awaiting_confirmation' : 'completed') : 'idle',
      runCount: countsMap.get(ag.id) || 0,
      lastAction: latest?.action || null,
      lastOutput: latest?.outputSummary || null,
      lastDurationMs: latest?.durationMs ?? null,
      lastRunAt: latest?.createdAt || null,
    };
  });

  res.json({
    aiConfigured: isGeminiConfigured(),
    aiMode: isGeminiConfigured() ? 'gemini' : 'deterministic',
    model: isGeminiConfigured() ? 'gemini-4-hydrogen' : 'VyaparVani Deterministic NLU + SQL Engine',
    agents: enrichedAgents,
    activities: mappedActivities,
  });
});

// REPORTS & CSV EXPORT
intelligenceRouter.get('/reports/daily', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const summary = getDashboardSummary(businessId, 1);
  res.json(summary);
});

intelligenceRouter.get('/reports/monthly', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const summary = getDashboardSummary(businessId, 30);
  res.json(summary);
});

intelligenceRouter.get('/reports/export', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const reportType = String(req.query.type || 'sales');
  const db = getDb();

  let csv = '';
  if (reportType === 'sales') {
    const sales = getSalesForBusiness(businessId);
    csv = 'InvoiceNo,Date,Customer,Subtotal,Discount,Tax,Total,Status,Cash,UPI,Card,Credit\n';
    csv += sales
      .map(
        (s) =>
          `"${s.invoiceNo}","${s.createdAt}","${(s.customerName || '').replace(/"/g, '""')}",${s.subtotal},${s.discount},${s.taxAmount},${s.totalAmount},"${s.paymentStatus}",${s.payments.cash},${s.payments.upi},${s.payments.card},${s.payments.credit}`,
      )
      .join('\n');
  } else if (reportType === 'credit') {
    const rows = db
      .prepare(
        `SELECT cl.created_at, c.name, cl.entry_type, cl.amount, cl.balance_after, cl.description
         FROM credit_ledger cl JOIN customers c ON c.id = cl.customer_id
         WHERE cl.business_id = ? ORDER BY cl.created_at DESC`,
      )
      .all(businessId) as Record<string, unknown>[];
    csv = 'Date,Customer,Type,Amount,BalanceAfter,Description\n';
    csv += rows
      .map(
        (r) =>
          `"${r.created_at}","${String(r.name).replace(/"/g, '""')}","${r.entry_type}",${r.amount},${r.balance_after},"${String(r.description).replace(/"/g, '""')}"`,
      )
      .join('\n');
  } else if (reportType === 'expenses') {
    const rows = db
      .prepare('SELECT expense_date, category, description, amount, payment_method FROM expenses WHERE business_id = ? ORDER BY expense_date DESC')
      .all(businessId) as Record<string, unknown>[];
    csv = 'Date,Category,Description,Amount,Method\n';
    csv += rows
      .map((r) => `"${r.expense_date}","${r.category}","${String(r.description).replace(/"/g, '""')}",${r.amount},"${r.payment_method}"`)
      .join('\n');
  } else {
    const rows = db
      .prepare('SELECT sku, name, category, unit, cost_price, selling_price, stock_qty, min_stock_level FROM products WHERE business_id = ? AND is_active = 1')
      .all(businessId) as Record<string, unknown>[];
    csv = 'SKU,Product,Category,Unit,CostPrice,SellingPrice,StockQty,MinStock\n';
    csv += rows
      .map((r) => `"${r.sku}","${String(r.name).replace(/"/g, '""')}","${r.category}","${r.unit}",${r.cost_price},${r.selling_price},${r.stock_qty},${r.min_stock_level}`)
      .join('\n');
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="vyaparvani-${reportType}-report.csv"`);
  res.send(csv);
});

// AUDIT LOGS & NOTIFICATIONS
intelligenceRouter.get('/audit-logs', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const db = getDb();
  const logs = db
    .prepare('SELECT * FROM audit_logs WHERE business_id = ? ORDER BY created_at DESC LIMIT 60')
    .all(businessId) as Record<string, unknown>[];
  res.json({
    logs: logs.map((l) => ({
      id: String(l.id),
      businessId: String(l.business_id),
      userId: String(l.user_id),
      userName: String(l.user_name),
      action: String(l.action),
      entityType: String(l.entity_type),
      entityId: String(l.entity_id),
      details: String(l.details || ''),
      createdAt: String(l.created_at),
    })),
  });
});

intelligenceRouter.get('/notifications', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const db = getDb();
  const items = db
    .prepare('SELECT * FROM notifications WHERE business_id = ? ORDER BY created_at DESC LIMIT 25')
    .all(businessId) as Record<string, unknown>[];
  res.json({
    notifications: items.map((n) => ({
      id: String(n.id),
      businessId: String(n.business_id),
      severity: String(n.severity),
      title: String(n.title),
      message: String(n.message),
      isRead: Number(n.is_read) === 1,
      createdAt: String(n.created_at),
    })),
  });
});

intelligenceRouter.post('/notifications/read-all', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const db = getDb();
  db.prepare('UPDATE notifications SET is_read = 1 WHERE business_id = ?').run(businessId);
  res.json({ ok: true });
});

// OFFLINE SYNC QUEUE (IDEMPOTENT)
intelligenceRouter.post('/sync', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const { transactions } = req.body || {};
  if (!Array.isArray(transactions)) {
    res.status(400).json({ error: 'transactions array is required.' });
    return;
  }

  const db = getDb();
  const synced: string[] = [];
  const skippedDuplicates: string[] = [];
  const errors: { clientTxId: string; error: string }[] = [];
  const now = new Date().toISOString();

  for (const tx of transactions) {
    const clientTxId = String(tx.clientTxId || '');
    if (!clientTxId) continue;

    const already = db
      .prepare('SELECT id FROM sync_queue WHERE client_tx_id = ?')
      .get(clientTxId);
    if (already) {
      skippedDuplicates.push(clientTxId);
      continue;
    }

    try {
      if (tx.kind === 'sale') {
        createSaleTransaction({
          businessId,
          userId: req.user!.id,
          ...(tx.body || {}),
          idempotencyKey: clientTxId,
        });
      } else if (tx.kind === 'credit') {
        createCreditOrRepaymentTransaction({
          businessId,
          entryType: 'credit_given',
          ...(tx.body || {}),
          idempotencyKey: clientTxId,
        });
      } else if (tx.kind === 'credit_payment') {
        createCreditOrRepaymentTransaction({
          businessId,
          entryType: 'payment_received',
          ...(tx.body || {}),
          idempotencyKey: clientTxId,
        });
      } else if (tx.kind === 'expense') {
        const b = tx.body || {};
        db.prepare(`
          INSERT INTO expenses (id, business_id, category, description, amount, payment_method, supplier_id, expense_date, idempotency_key, created_at)
          VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
        `).run(
          `exp-${crypto.randomUUID().slice(0, 10)}`,
          businessId,
          String(b.category || 'Operations'),
          String(b.description || 'Offline expense'),
          Number(b.amount || 0),
          String(b.paymentMethod || 'cash'),
          String(b.expenseDate || now.slice(0, 10)),
          clientTxId,
          now,
        );
      }

      db.prepare(`
        INSERT INTO sync_queue (id, business_id, client_tx_id, payload_json, status, synced_at, created_at)
        VALUES (?, ?, ?, ?, 'synced', ?, ?)
      `).run(`sq-${crypto.randomUUID().slice(0, 10)}`, businessId, clientTxId, JSON.stringify(tx), now, now);

      synced.push(clientTxId);
    } catch (err) {
      errors.push({ clientTxId, error: err instanceof Error ? err.message : 'Sync error' });
    }
  }

  writeAuditLog(
    businessId,
    req.user!,
    'OFFLINE_QUEUE_SYNCED',
    'sync_queue',
    businessId,
    `Synced ${synced.length}, skipped ${skippedDuplicates.length} duplicates`,
  );

  res.json({ synced, skippedDuplicates, errors });
});

// RESTAURANT MODE ROUTES
intelligenceRouter.get('/restaurant/overview', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const db = getDb();
  let tables = db
    .prepare('SELECT * FROM restaurant_tables WHERE business_id = ? ORDER BY table_number ASC')
    .all(businessId) as Record<string, unknown>[];

  if (tables.length === 0) {
    const stmt = db.prepare('INSERT INTO restaurant_tables (id, business_id, table_number, seats, status) VALUES (?, ?, ?, ?, ?)');
    for (let t = 1; t <= 6; t++) {
      stmt.run(`tbl-${businessId}-${t}`, businessId, t, 4, 'available');
    }
    tables = db
      .prepare('SELECT * FROM restaurant_tables WHERE business_id = ? ORDER BY table_number ASC')
      .all(businessId) as Record<string, unknown>[];
  }

  const orders = db
    .prepare('SELECT * FROM restaurant_orders WHERE business_id = ? ORDER BY created_at DESC')
    .all(businessId) as Record<string, unknown>[];

  res.json({
    tables: tables.map((t) => ({
      id: String(t.id),
      businessId: String(t.business_id),
      tableNumber: Number(t.table_number),
      seats: Number(t.seats),
      status: String(t.status),
    })),
    orders: orders.map((o) => ({
      id: String(o.id),
      businessId: String(o.business_id),
      tableId: String(o.table_id),
      tableNumber: Number(o.table_number),
      items: JSON.parse(String(o.items_json || '[]')),
      totalAmount: Number(o.total_amount),
      kitchenStatus: String(o.kitchen_status),
      paymentStatus: String(o.payment_status),
      createdAt: String(o.created_at),
    })),
  });
});

intelligenceRouter.post('/restaurant/orders', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const { tableNumber, items } = req.body || {};
  if (!tableNumber || !Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'tableNumber and items are required.' });
    return;
  }
  const db = getDb();
  const tbl = db
    .prepare('SELECT id FROM restaurant_tables WHERE business_id = ? AND table_number = ?')
    .get(businessId, Number(tableNumber)) as { id: string } | undefined;
  const orderId = `ro-${crypto.randomUUID().slice(0, 10)}`;
  const total = items.reduce(
    (s: number, it: { quantity: number; price: number }) => s + Number(it.quantity) * Number(it.price),
    0,
  );
  const now = new Date().toISOString();

  withTransaction(db, () => {
    db.prepare(`
      INSERT INTO restaurant_orders (id, business_id, table_id, table_number, items_json, total_amount, kitchen_status, payment_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', 'unpaid', ?)
    `).run(orderId, businessId, tbl?.id || `tbl-${tableNumber}`, Number(tableNumber), JSON.stringify(items), total, now);
    if (tbl) {
      db.prepare("UPDATE restaurant_tables SET status = 'occupied' WHERE id = ?").run(tbl.id);
    }
    writeAuditLog(businessId, req.user!, 'KOT_CREATED', 'restaurant_order', orderId, `Table ${tableNumber} · ₹${total}`);
  });

  res.status(201).json({ id: orderId, totalAmount: total });
});

intelligenceRouter.put('/restaurant/orders/:id', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const db = getDb();
  const orderId = String(req.params.id);
  const order = db
    .prepare('SELECT * FROM restaurant_orders WHERE id = ? AND business_id = ?')
    .get(orderId, businessId) as Record<string, unknown> | undefined;
  if (!order) {
    res.status(404).json({ error: 'Restaurant order not found.' });
    return;
  }
  const { kitchenStatus, paymentStatus } = req.body || {};
  withTransaction(db, () => {
    db.prepare(`
      UPDATE restaurant_orders
      SET kitchen_status = COALESCE(?, kitchen_status),
          payment_status = COALESCE(?, payment_status)
      WHERE id = ?
    `).run(kitchenStatus || null, paymentStatus || null, orderId);

    if (paymentStatus === 'paid' && order.payment_status !== 'paid') {
      const items = JSON.parse(String(order.items_json || '[]')) as {
        productId?: string;
        name: string;
        quantity: number;
        price: number;
      }[];
      createSaleTransaction({
        businessId,
        userId: req.user!.id,
        customerName: `Table ${order.table_number} Guest`,
        items: items.map((i) => ({
          productId: null,
          productName: i.name,
          quantity: i.quantity,
          unitPrice: i.price,
          lineTotal: i.quantity * i.price,
        })),
        discount: 0,
        payments: { cash: 0, upi: Number(order.total_amount), card: 0, credit: 0 },
        notes: `Restaurant Table ${order.table_number}`,
        idempotencyKey: `rest-settle-${orderId}`,
      });
      db.prepare("UPDATE restaurant_tables SET status = 'available' WHERE id = ?").run(String(order.table_id));
    }
  });
  res.json({ ok: true });
});

// BOUTIQUE MODE ROUTES
intelligenceRouter.get('/boutique/variants', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM boutique_variants WHERE business_id = ? ORDER BY garment_name ASC')
    .all(businessId) as Record<string, unknown>[];
  res.json({
    variants: rows.map((v) => ({
      id: String(v.id),
      businessId: String(v.business_id),
      productId: v.product_id ? String(v.product_id) : null,
      garmentName: String(v.garment_name),
      size: String(v.size),
      color: String(v.color),
      fabric: String(v.fabric),
      price: Number(v.price),
      stockQty: Number(v.stock_qty),
      customerName: String(v.customer_name || ''),
      measurements: JSON.parse(String(v.measurements_json || '{}')),
      alterationStatus: String(v.alteration_status),
      orderStatus: String(v.order_status),
    })),
  });
});

intelligenceRouter.post('/boutique/variants', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const { garmentName, size, color, fabric, price, stockQty, customerName, measurements, alterationStatus, orderStatus } = req.body || {};
  if (!garmentName || !size || !color) {
    res.status(400).json({ error: 'garmentName, size, and color are required.' });
    return;
  }
  const db = getDb();
  const id = `bv-${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(`
    INSERT INTO boutique_variants (id, business_id, product_id, garment_name, size, color, fabric, price, stock_qty, customer_name, measurements_json, alteration_status, order_status)
    VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    businessId,
    String(garmentName),
    String(size),
    String(color),
    String(fabric || 'Cotton'),
    Number(price || 0),
    Number(stockQty || 1),
    String(customerName || ''),
    JSON.stringify(measurements || {}),
    String(alterationStatus || 'none'),
    String(orderStatus || 'catalogue'),
  );
  res.status(201).json({ id, ok: true });
});

intelligenceRouter.put('/boutique/variants/:id', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const db = getDb();
  const id = String(req.params.id);
  const existing = db
    .prepare('SELECT * FROM boutique_variants WHERE id = ? AND business_id = ?')
    .get(id, businessId);
  if (!existing) {
    res.status(404).json({ error: 'Boutique variant not found.' });
    return;
  }
  const { alterationStatus, orderStatus, stockQty, measurements, customerName } = req.body || {};
  db.prepare(`
    UPDATE boutique_variants
    SET alteration_status = COALESCE(?, alteration_status),
        order_status = COALESCE(?, order_status),
        stock_qty = COALESCE(?, stock_qty),
        customer_name = COALESCE(?, customer_name),
        measurements_json = COALESCE(?, measurements_json)
    WHERE id = ? AND business_id = ?
  `).run(
    alterationStatus || null,
    orderStatus || null,
    stockQty !== undefined ? Number(stockQty) : null,
    customerName !== undefined ? String(customerName) : null,
    measurements ? JSON.stringify(measurements) : null,
    id,
    businessId,
  );
  res.json({ ok: true });
});
