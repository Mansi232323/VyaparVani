import crypto from 'node:crypto';
import { Router } from 'express';
import { assertBusinessOwnership, requireAuth, writeAuditLog, type AuthenticatedRequest } from '../auth/auth';
import { getDb, withTransaction } from '../db/database';
import {
  createCreditOrRepaymentTransaction,
  createSaleTransaction,
  getDashboardSummary,
  getReorderIntelForBusiness,
  getSalesForBusiness,
  mapCustomerRow,
  mapProductRow,
} from '../services/businessService';

export const commerceRouter = Router();
commerceRouter.use(requireAuth);

function resolveBusinessId(req: AuthenticatedRequest): string {
  const bId =
    (req.query.businessId as string) ||
    (req.headers['x-business-id'] as string) ||
    (req.body?.businessId as string) ||
    '';
  return String(bId);
}

function guardBusiness(req: AuthenticatedRequest, res: import('express').Response): string | null {
  const businessId = resolveBusinessId(req);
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

commerceRouter.get('/dashboard', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const days = Number(req.query.days || 30);
  const summary = getDashboardSummary(businessId, Number.isFinite(days) ? days : 30);
  res.json(summary);
});

// PRODUCTS & INVENTORY
commerceRouter.get('/products', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM products WHERE business_id = ? AND is_active = 1 ORDER BY name ASC')
    .all(businessId) as Record<string, unknown>[];
  res.json({ products: rows.map(mapProductRow) });
});

commerceRouter.post('/products', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const { name, sku, category, unit, costPrice, sellingPrice, taxRate, stockQty, minStockLevel } = req.body || {};
  if (!name || Number(sellingPrice) < 0 || Number(stockQty) < 0) {
    res.status(400).json({ error: 'Valid product name, non-negative sellingPrice, and stockQty are required.' });
    return;
  }

  const db = getDb();
  const id = `prod-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const safeSku = String(sku || `SKU-${Math.floor(1000 + Math.random() * 9000)}`);

  db.prepare(`
    INSERT INTO products (id, business_id, sku, name, category, unit, cost_price, selling_price, tax_rate, stock_qty, min_stock_level, is_active, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(
    id,
    businessId,
    safeSku,
    String(name).trim(),
    String(category || 'General'),
    String(unit || 'pcs'),
    Number(costPrice || 0),
    Number(sellingPrice || 0),
    Number(taxRate || 0),
    Number(stockQty || 0),
    Number(minStockLevel || 5),
    now,
  );

  writeAuditLog(businessId, req.user!, 'PRODUCT_CREATED', 'product', id, `Added product ${name} (qty ${stockQty})`);
  const created = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json({ product: mapProductRow(created) });
});

commerceRouter.put('/products/:id', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const db = getDb();
  const prodId = String(req.params.id);
  const existing = db
    .prepare('SELECT * FROM products WHERE id = ? AND business_id = ?')
    .get(prodId, businessId) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Product not found in this business.' });
    return;
  }

  const { name, category, unit, costPrice, sellingPrice, taxRate, stockQty, minStockLevel } = req.body || {};
  if ((stockQty !== undefined && Number(stockQty) < 0) || (sellingPrice !== undefined && Number(sellingPrice) < 0)) {
    res.status(400).json({ error: 'Stock quantity and price cannot be negative.' });
    return;
  }

  const now = new Date().toISOString();
  withTransaction(db, () => {
    db.prepare(`
      UPDATE products
      SET name = COALESCE(?, name),
          category = COALESCE(?, category),
          unit = COALESCE(?, unit),
          cost_price = COALESCE(?, cost_price),
          selling_price = COALESCE(?, selling_price),
          tax_rate = COALESCE(?, tax_rate),
          stock_qty = COALESCE(?, stock_qty),
          min_stock_level = COALESCE(?, min_stock_level),
          updated_at = ?
      WHERE id = ? AND business_id = ?
    `).run(
      name ? String(name).trim() : null,
      category ? String(category) : null,
      unit ? String(unit) : null,
      costPrice !== undefined ? Number(costPrice) : null,
      sellingPrice !== undefined ? Number(sellingPrice) : null,
      taxRate !== undefined ? Number(taxRate) : null,
      stockQty !== undefined ? Number(stockQty) : null,
      minStockLevel !== undefined ? Number(minStockLevel) : null,
      now,
      prodId,
      businessId,
    );

    if (stockQty !== undefined && Number(stockQty) !== Number(existing.stock_qty)) {
      const delta = Number(stockQty) - Number(existing.stock_qty);
      db.prepare(`
        INSERT INTO inventory_movements (id, business_id, product_id, delta_qty, reason, reference_id, created_at)
        VALUES (?, ?, ?, ?, 'manual_adjustment', '', ?)
      `).run(`mov-${crypto.randomUUID().slice(0, 10)}`, businessId, prodId, delta, now);
    }

    writeAuditLog(businessId, req.user!, 'PRODUCT_UPDATED', 'product', prodId, `Updated ${name || existing.name}`);
  });

  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(prodId) as Record<string, unknown>;
  res.json({ product: mapProductRow(updated) });
});

commerceRouter.get('/inventory', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const db = getDb();
  const products = (db.prepare('SELECT * FROM products WHERE business_id = ? AND is_active = 1 ORDER BY stock_qty ASC').all(businessId) as Record<string, unknown>[]).map(mapProductRow);
  const movements = db
    .prepare(
      `SELECT m.*, p.name as product_name
       FROM inventory_movements m
       JOIN products p ON p.id = m.product_id
       WHERE m.business_id = ?
       ORDER BY m.created_at DESC
       LIMIT 30`,
    )
    .all(businessId);
  const reorderRecommendations = getReorderIntelForBusiness(businessId);
  res.json({ products, movements, reorderRecommendations });
});

commerceRouter.post('/inventory', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const { productId, deltaQty, reason } = req.body || {};
  const delta = Number(deltaQty);
  if (!productId || !Number.isFinite(delta) || delta === 0) {
    res.status(400).json({ error: 'productId and non-zero deltaQty are required.' });
    return;
  }

  const db = getDb();
  const prod = db
    .prepare('SELECT * FROM products WHERE id = ? AND business_id = ?')
    .get(String(productId), businessId) as Record<string, unknown> | undefined;
  if (!prod) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const nextQty = Number(prod.stock_qty) + delta;
  if (nextQty < 0) {
    res.status(400).json({ error: `Stock cannot become negative (current: ${prod.stock_qty}).` });
    return;
  }

  const now = new Date().toISOString();
  withTransaction(db, () => {
    db.prepare('UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ?').run(nextQty, now, String(prod.id));
    db.prepare(`
      INSERT INTO inventory_movements (id, business_id, product_id, delta_qty, reason, reference_id, created_at)
      VALUES (?, ?, ?, ?, ?, '', ?)
    `).run(`mov-${crypto.randomUUID().slice(0, 10)}`, businessId, String(prod.id), delta, String(reason || 'restock'), now);
    writeAuditLog(businessId, req.user!, 'STOCK_ADJUSTED', 'product', String(prod.id), `${prod.name}: ${delta > 0 ? '+' : ''}${delta} (${reason || 'restock'})`);
  });

  res.json({ ok: true, stockQty: nextQty });
});

// CUSTOMERS
commerceRouter.get('/customers', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM customers WHERE business_id = ? ORDER BY outstanding_balance DESC, total_spent DESC')
    .all(businessId) as Record<string, unknown>[];
  res.json({ customers: rows.map(mapCustomerRow) });
});

commerceRouter.post('/customers', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const { name, phone, email, segment, creditLimit } = req.body || {};
  if (!name || !String(name).trim()) {
    res.status(400).json({ error: 'Customer name is required.' });
    return;
  }

  const db = getDb();
  const id = `cust-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO customers (id, business_id, name, phone, email, segment, credit_limit, total_spent, outstanding_balance, last_purchase_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, NULL, ?)
  `).run(
    id,
    businessId,
    String(name).trim(),
    String(phone || '').trim(),
    String(email || '').trim(),
    String(segment || 'regular'),
    Number(creditLimit || 5000),
    now,
  );

  writeAuditLog(businessId, req.user!, 'CUSTOMER_CREATED', 'customer', id, `Added customer ${name}`);
  const row = db.prepare('SELECT * FROM customers WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json({ customer: mapCustomerRow(row) });
});

// SALES & INVOICES
commerceRouter.get('/sales', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  res.json({ sales: getSalesForBusiness(businessId) });
});

commerceRouter.post('/sales', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  try {
    const { customerId, customerName, items, discount, taxRate, payments, notes, idempotencyKey } = req.body || {};
    const result = createSaleTransaction({
      businessId,
      userId: req.user!.id,
      customerId,
      customerName,
      items,
      discount: Number(discount || 0),
      taxRatePercent: Number(taxRate || 0),
      payments,
      notes,
      idempotencyKey,
    });
    if (!result.duplicate) {
      writeAuditLog(
        businessId,
        req.user!,
        'SALE_RECORDED',
        'sale',
        result.sale.id,
        `Invoice ${result.sale.invoiceNo} · ₹${result.sale.totalAmount} (${result.sale.paymentStatus})`,
      );
    }
    res.status(result.duplicate ? 200 : 201).json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to record sale.' });
  }
});

commerceRouter.get('/invoices', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const db = getDb();
  const invoices = db
    .prepare('SELECT * FROM invoices WHERE business_id = ? ORDER BY issued_at DESC')
    .all(businessId);
  res.json({ invoices });
});

// CREDIT / UDHAAR LEDGER
commerceRouter.get('/credit', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const db = getDb();
  const entries = db
    .prepare(
      `SELECT cl.*, c.name AS customer_name, c.phone AS customer_phone
       FROM credit_ledger cl
       JOIN customers c ON c.id = cl.customer_id
       WHERE cl.business_id = ?
       ORDER BY cl.created_at DESC`,
    )
    .all(businessId) as Record<string, unknown>[];

  const customers = (
    db
      .prepare('SELECT * FROM customers WHERE business_id = ? ORDER BY outstanding_balance DESC')
      .all(businessId) as Record<string, unknown>[]
  ).map(mapCustomerRow);

  res.json({
    entries: entries.map((e) => ({
      id: String(e.id),
      businessId: String(e.business_id),
      customerId: String(e.customer_id),
      customerName: String(e.customer_name),
      customerPhone: String(e.customer_phone || ''),
      entryType: e.entry_type,
      amount: Number(e.amount),
      balanceAfter: Number(e.balance_after),
      description: String(e.description || ''),
      dueDate: e.due_date ? String(e.due_date) : null,
      createdAt: String(e.created_at),
    })),
    customers,
  });
});

commerceRouter.post('/credit', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  try {
    const { customerId, customerName, amount, description, dueDate, idempotencyKey } = req.body || {};
    const result = createCreditOrRepaymentTransaction({
      businessId,
      customerId,
      customerName,
      entryType: 'credit_given',
      amount: Number(amount),
      description,
      dueDate,
      idempotencyKey,
    });
    if (!result.duplicate) {
      writeAuditLog(
        businessId,
        req.user!,
        'CREDIT_ADDED',
        'credit_ledger',
        result.entryId,
        `${result.customerName} +₹${amount} udhaar (balance ₹${result.newBalance})`,
      );
    }
    res.status(result.duplicate ? 200 : 201).json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create credit entry.' });
  }
});

commerceRouter.post('/credit/:id/payment', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  try {
    const targetId = String(req.params.id);
    const { amount, paymentMethod, description, idempotencyKey } = req.body || {};
    // :id can be customerId or credit_ledger id
    const db = getDb();
    let customerId = targetId;
    const custCheck = db
      .prepare('SELECT id FROM customers WHERE id = ? AND business_id = ?')
      .get(targetId, businessId) as { id: string } | undefined;
    if (!custCheck) {
      const ledgerRow = db
        .prepare('SELECT customer_id FROM credit_ledger WHERE id = ? AND business_id = ?')
        .get(targetId, businessId) as { customer_id: string } | undefined;
      if (ledgerRow) customerId = ledgerRow.customer_id;
    }

    const result = createCreditOrRepaymentTransaction({
      businessId,
      customerId,
      entryType: 'payment_received',
      amount: Number(amount),
      paymentMethod: paymentMethod || 'cash',
      description: description || 'Repayment received',
      idempotencyKey,
    });
    if (!result.duplicate) {
      writeAuditLog(
        businessId,
        req.user!,
        'CREDIT_REPAYMENT',
        'credit_ledger',
        result.entryId,
        `${result.customerName} repaid ₹${amount} via ${paymentMethod || 'cash'} (balance ₹${result.newBalance})`,
      );
    }
    res.status(result.duplicate ? 200 : 201).json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to record payment.' });
  }
});

// EXPENSES
commerceRouter.get('/expenses', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT e.*, s.name AS supplier_name
       FROM expenses e
       LEFT JOIN suppliers s ON s.id = e.supplier_id
       WHERE e.business_id = ?
       ORDER BY e.expense_date DESC, e.created_at DESC`,
    )
    .all(businessId) as Record<string, unknown>[];
  res.json({
    expenses: rows.map((r) => ({
      id: String(r.id),
      businessId: String(r.business_id),
      category: String(r.category),
      description: String(r.description),
      amount: Number(r.amount),
      paymentMethod: String(r.payment_method),
      supplierId: r.supplier_id ? String(r.supplier_id) : null,
      supplierName: r.supplier_name ? String(r.supplier_name) : undefined,
      expenseDate: String(r.expense_date),
      createdAt: String(r.created_at),
    })),
  });
});

commerceRouter.post('/expenses', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const { category, description, amount, paymentMethod, supplierId, expenseDate, idempotencyKey } = req.body || {};
  const numAmt = Number(amount);
  if (!category || !description || !Number.isFinite(numAmt) || numAmt <= 0) {
    res.status(400).json({ error: 'Category, description, and positive amount are required.' });
    return;
  }

  const db = getDb();
  if (idempotencyKey) {
    const dup = db.prepare('SELECT id FROM expenses WHERE idempotency_key = ?').get(String(idempotencyKey));
    if (dup) {
      res.json({ ok: true, duplicate: true, id: (dup as { id: string }).id });
      return;
    }
  }

  const id = `exp-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO expenses (id, business_id, category, description, amount, payment_method, supplier_id, expense_date, idempotency_key, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    businessId,
    String(category),
    String(description).trim(),
    numAmt,
    String(paymentMethod || 'cash'),
    supplierId ? String(supplierId) : null,
    String(expenseDate || now.slice(0, 10)),
    idempotencyKey ? String(idempotencyKey) : null,
    now,
  );

  writeAuditLog(businessId, req.user!, 'EXPENSE_RECORDED', 'expense', id, `${category}: ₹${numAmt}`);
  res.status(201).json({ id, ok: true });
});

// SUPPLIERS & PURCHASE ORDERS
commerceRouter.get('/suppliers', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const db = getDb();
  const suppliers = (
    db.prepare('SELECT * FROM suppliers WHERE business_id = ? ORDER BY name ASC').all(businessId) as Record<string, unknown>[]
  ).map((s) => ({
    id: String(s.id),
    businessId: String(s.business_id),
    name: String(s.name),
    phone: String(s.phone || ''),
    category: String(s.category || ''),
    address: String(s.address || ''),
    outstandingPayable: Number(s.outstanding_payable),
    createdAt: String(s.created_at),
  }));

  const purchaseOrders = (
    db
      .prepare(
        `SELECT po.*, s.name AS supplier_name, s.phone AS supplier_phone
         FROM purchase_orders po
         LEFT JOIN suppliers s ON s.id = po.supplier_id
         WHERE po.business_id = ?
         ORDER BY po.created_at DESC`,
      )
      .all(businessId) as Record<string, unknown>[]
  ).map((po) => ({
    id: String(po.id),
    businessId: String(po.business_id),
    supplierId: String(po.supplier_id),
    supplierName: String(po.supplier_name || 'Supplier'),
    supplierPhone: String(po.supplier_phone || ''),
    items: JSON.parse(String(po.items_json || '[]')),
    totalAmount: Number(po.total_amount),
    status: String(po.status),
    whatsappDraft: String(po.whatsapp_draft || ''),
    createdAt: String(po.created_at),
  }));

  res.json({ suppliers, purchaseOrders });
});

commerceRouter.post('/suppliers', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const { name, phone, category, address, outstandingPayable } = req.body || {};
  if (!name) {
    res.status(400).json({ error: 'Supplier name is required.' });
    return;
  }

  const db = getDb();
  const id = `sup-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO suppliers (id, business_id, name, phone, category, address, outstanding_payable, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    businessId,
    String(name).trim(),
    String(phone || '').trim(),
    String(category || 'General'),
    String(address || '').trim(),
    Number(outstandingPayable || 0),
    now,
  );
  writeAuditLog(businessId, req.user!, 'SUPPLIER_CREATED', 'supplier', id, `Added supplier ${name}`);
  res.status(201).json({ id, ok: true });
});

commerceRouter.post('/purchase-orders', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const { supplierId, items, whatsappDraft } = req.body || {};
  if (!supplierId || !Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'supplierId and items are required.' });
    return;
  }
  const totalAmount = items.reduce(
    (s: number, it: { quantity: number; unitCost: number }) => s + Number(it.quantity) * Number(it.unitCost),
    0,
  );
  const db = getDb();
  const id = `po-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO purchase_orders (id, business_id, supplier_id, items_json, total_amount, status, whatsapp_draft, created_at)
    VALUES (?, ?, ?, ?, ?, 'draft', ?, ?)
  `).run(id, businessId, String(supplierId), JSON.stringify(items), totalAmount, String(whatsappDraft || ''), now);

  writeAuditLog(businessId, req.user!, 'PO_CREATED', 'purchase_order', id, `Created PO ₹${totalAmount}`);
  res.status(201).json({ id, totalAmount });
});

commerceRouter.put('/purchase-orders/:id', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const db = getDb();
  const poId = String(req.params.id);
  const po = db
    .prepare('SELECT * FROM purchase_orders WHERE id = ? AND business_id = ?')
    .get(poId, businessId) as Record<string, unknown> | undefined;
  if (!po) {
    res.status(404).json({ error: 'Purchase order not found.' });
    return;
  }
  const { status } = req.body || {};
  const now = new Date().toISOString();

  withTransaction(db, () => {
    db.prepare('UPDATE purchase_orders SET status = ? WHERE id = ?').run(String(status || 'received'), poId);
    if (status === 'received' && po.status !== 'received') {
      const items = JSON.parse(String(po.items_json || '[]')) as { productId?: string; quantity: number }[];
      for (const item of items) {
        if (item.productId) {
          db.prepare('UPDATE products SET stock_qty = stock_qty + ?, updated_at = ? WHERE id = ? AND business_id = ?')
            .run(Number(item.quantity), now, item.productId, businessId);
          db.prepare(`
            INSERT INTO inventory_movements (id, business_id, product_id, delta_qty, reason, reference_id, created_at)
            VALUES (?, ?, ?, ?, 'purchase_received', ?, ?)
          `).run(`mov-${crypto.randomUUID().slice(0, 10)}`, businessId, item.productId, Number(item.quantity), poId, now);
        }
      }
    }
    writeAuditLog(businessId, req.user!, 'PO_STATUS_UPDATED', 'purchase_order', poId, `Status -> ${status}`);
  });

  res.json({ ok: true });
});

// CUSTOMER FEEDBACK (VOICE & MANUAL)
commerceRouter.get('/feedback', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM customer_feedback WHERE business_id = ? ORDER BY created_at DESC')
    .all(businessId) as Record<string, unknown>[];

  const feedback = rows.map((r) => ({
    id: String(r.id),
    businessId: String(r.business_id),
    customerId: r.customer_id ? String(r.customer_id) : null,
    customerName: String(r.customer_name),
    rating: Number(r.rating),
    sentiment: String(r.sentiment) as 'positive' | 'neutral' | 'negative',
    category: String(r.category) as 'store' | 'delivery' | 'quality' | 'pricing' | 'service',
    comment: String(r.comment),
    status: String(r.status) as 'open' | 'resolved',
    source: String(r.source) as 'voice' | 'manual',
    createdAt: String(r.created_at),
  }));

  const totalCount = feedback.length;
  const avgRating =
    totalCount > 0
      ? Math.round((feedback.reduce((s, f) => s + f.rating, 0) / totalCount) * 10) / 10
      : 0;
  const positiveCount = feedback.filter((f) => f.sentiment === 'positive').length;
  const neutralCount = feedback.filter((f) => f.sentiment === 'neutral').length;
  const negativeCount = feedback.filter((f) => f.sentiment === 'negative').length;
  const openCount = feedback.filter((f) => f.status === 'open').length;

  res.json({
    feedback,
    stats: {
      avgRating,
      totalCount,
      positiveCount,
      neutralCount,
      negativeCount,
      openCount,
    },
  });
});

commerceRouter.post('/feedback', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const { customerId, customerName, rating, sentiment, category, comment, source } = req.body || {};
  const numRating = Math.round(Number(rating));
  if (!Number.isFinite(numRating) || numRating < 1 || numRating > 5) {
    res.status(400).json({ error: 'Rating between 1 and 5 stars is required.' });
    return;
  }
  if (!comment || !String(comment).trim()) {
    res.status(400).json({ error: 'Feedback comment is required.' });
    return;
  }

  const db = getDb();
  let resolvedCustId: string | null = customerId ? String(customerId) : null;
  let resolvedCustName = String(customerName || '').trim();

  if (resolvedCustId) {
    const cRow = db
      .prepare('SELECT id, name FROM customers WHERE id = ? AND business_id = ?')
      .get(resolvedCustId, businessId) as { id: string; name: string } | undefined;
    if (cRow) {
      resolvedCustName = resolvedCustName || cRow.name;
    } else {
      resolvedCustId = null;
    }
  } else if (resolvedCustName) {
    const cMatch = db
      .prepare('SELECT id, name FROM customers WHERE business_id = ? AND LOWER(name) LIKE ? LIMIT 1')
      .get(businessId, `%${resolvedCustName.toLowerCase()}%`) as { id: string; name: string } | undefined;
    if (cMatch) {
      resolvedCustId = cMatch.id;
      resolvedCustName = cMatch.name;
    }
  }

  if (!resolvedCustName) {
    resolvedCustName = 'Walk-in Customer';
  }

  const allowedSentiments = new Set(['positive', 'neutral', 'negative']);
  const derivedSentiment = numRating >= 4 ? 'positive' : numRating === 3 ? 'neutral' : 'negative';
  const finalSentiment = allowedSentiments.has(String(sentiment)) ? String(sentiment) : derivedSentiment;
  const allowedCats = new Set(['store', 'delivery', 'quality', 'pricing', 'service']);
  const finalCat = allowedCats.has(String(category)) ? String(category) : 'store';
  const finalSource = source === 'voice' ? 'voice' : 'manual';

  const id = `fb-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO customer_feedback (id, business_id, customer_id, customer_name, rating, sentiment, category, comment, status, source, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)
  `).run(id, businessId, resolvedCustId, resolvedCustName, numRating, finalSentiment, finalCat, String(comment).trim(), finalSource, now);

  writeAuditLog(
    businessId,
    req.user!,
    'FEEDBACK_LOGGED',
    'feedback',
    id,
    `${resolvedCustName} · ${numRating}/5 (${finalSentiment})`,
  );

  res.status(201).json({
    feedback: {
      id,
      businessId,
      customerId: resolvedCustId,
      customerName: resolvedCustName,
      rating: numRating,
      sentiment: finalSentiment,
      category: finalCat,
      comment: String(comment).trim(),
      status: 'open',
      source: finalSource,
      createdAt: now,
    },
  });
});

commerceRouter.put('/feedback/:id', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const id = String(req.params.id);
  const { status } = req.body || {};
  if (status !== 'open' && status !== 'resolved') {
    res.status(400).json({ error: 'Valid status ("open" or "resolved") is required.' });
    return;
  }
  const db = getDb();
  const existing = db
    .prepare('SELECT id, customer_name FROM customer_feedback WHERE id = ? AND business_id = ?')
    .get(id, businessId) as { id: string; customer_name: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Feedback entry not found.' });
    return;
  }
  db.prepare('UPDATE customer_feedback SET status = ? WHERE id = ? AND business_id = ?').run(status, id, businessId);
  writeAuditLog(businessId, req.user!, 'FEEDBACK_STATUS_UPDATED', 'feedback', id, `${existing.customer_name} -> ${status}`);
  res.json({ ok: true, status });
});

// UPI SCANNER PAYMENT CONFIRMATION
commerceRouter.post('/upi/mark-paid', (req: AuthenticatedRequest, res) => {
  const businessId = guardBusiness(req, res);
  if (!businessId) return;
  const { mode, amount, customerId, customerName, note, upiRef } = req.body || {};
  const numAmount = Number(amount);
  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    res.status(400).json({ error: 'Valid positive UPI payment amount is required.' });
    return;
  }

  try {
    if (mode === 'repayment') {
      const result = createCreditOrRepaymentTransaction({
        businessId,
        customerId: customerId ? String(customerId) : undefined,
        customerName: customerName ? String(customerName) : undefined,
        entryType: 'payment_received',
        amount: numAmount,
        paymentMethod: 'upi',
        description: `${note ? `${note} ` : ''}${upiRef ? `(${upiRef})` : 'UPI QR Payment'}`.trim(),
      });
      writeAuditLog(
        businessId,
        req.user!,
        'UPI_REPAYMENT_CONFIRMED',
        'credit_ledger',
        result.entryId,
        `UPI ₹${numAmount} from ${result.customerName}`,
      );
      res.status(201).json({
        mode: 'repayment',
        message: `UPI payment of ₹${numAmount} recorded against ${result.customerName}'s Udhaar ledger (New balance ₹${result.newBalance}).`,
        result,
      });
      return;
    }

    const saleRes = createSaleTransaction({
      businessId,
      userId: req.user!.id,
      customerId: customerId ? String(customerId) : undefined,
      customerName: customerName ? String(customerName) : 'Walk-in UPI Customer',
      items: [
        {
          productId: null,
          productName: note ? String(note).trim() : 'UPI QR Counter Collection',
          quantity: 1,
          unitPrice: numAmount,
          lineTotal: numAmount,
        },
      ],
      discount: 0,
      taxRatePercent: 0,
      payments: { cash: 0, upi: numAmount, card: 0, credit: 0 },
      notes: upiRef ? `UPI Ref: ${upiRef}` : 'Collected via VyaparVani UPI Scanner',
    });

    writeAuditLog(
      businessId,
      req.user!,
      'UPI_SALE_CONFIRMED',
      'sale',
      saleRes.sale.id,
      `UPI QR ₹${numAmount} · Invoice ${saleRes.sale.invoiceNo}`,
    );

    res.status(201).json({
      mode: 'sale',
      message: `UPI payment of ₹${numAmount} confirmed and saved as Invoice ${saleRes.sale.invoiceNo}.`,
      sale: saleRes.sale,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to confirm UPI payment.' });
  }
});
