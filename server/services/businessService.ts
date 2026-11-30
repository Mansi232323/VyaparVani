import crypto from 'node:crypto';
import { getDb, withTransaction } from '../db/database';
import {
  computeInventoryValue,
  computeReorderRecommendations,
  generateDuplicateFingerprint,
  roundCurrency,
  validateCreditTransaction,
  validateSaleInput,
} from '../../src/utils/businessRules';
import type {
  Customer,
  DashboardSummary,
  PaymentSplit,
  Product,
  Sale,
  SaleItem,
} from '../../src/types/index';

export function mapProductRow(r: Record<string, unknown>): Product {
  return {
    id: String(r.id),
    businessId: String(r.business_id),
    sku: String(r.sku),
    name: String(r.name),
    category: String(r.category),
    unit: String(r.unit),
    costPrice: Number(r.cost_price),
    sellingPrice: Number(r.selling_price),
    taxRate: Number(r.tax_rate),
    stockQty: Number(r.stock_qty),
    minStockLevel: Number(r.min_stock_level),
    isActive: Number(r.is_active) === 1,
    updatedAt: String(r.updated_at),
  };
}

export function mapCustomerRow(r: Record<string, unknown>): Customer {
  return {
    id: String(r.id),
    businessId: String(r.business_id),
    name: String(r.name),
    phone: String(r.phone || ''),
    email: String(r.email || ''),
    segment: (r.segment as Customer['segment']) || 'regular',
    creditLimit: Number(r.credit_limit),
    totalSpent: Number(r.total_spent),
    outstandingBalance: Number(r.outstanding_balance),
    lastPurchaseAt: r.last_purchase_at ? String(r.last_purchase_at) : null,
    createdAt: String(r.created_at),
  };
}

export function getSalesForBusiness(businessId: string): Sale[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT s.*, c.name AS customer_name
       FROM sales s
       LEFT JOIN customers c ON c.id = s.customer_id
       WHERE s.business_id = ?
       ORDER BY s.created_at DESC`,
    )
    .all(businessId) as Record<string, unknown>[];

  const itemStmt = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?');
  const payStmt = db.prepare('SELECT method, amount FROM payments WHERE sale_id = ?');

  return rows.map((r) => {
    const items = (itemStmt.all(String(r.id)) as Record<string, unknown>[]).map((it) => ({
      id: String(it.id),
      productId: it.product_id ? String(it.product_id) : null,
      productName: String(it.product_name),
      quantity: Number(it.quantity),
      unitPrice: Number(it.unit_price),
      lineTotal: Number(it.line_total),
    }));

    const payRows = payStmt.all(String(r.id)) as { method: string; amount: number }[];
    const payments: PaymentSplit = { cash: 0, upi: 0, card: 0, credit: 0 };
    for (const p of payRows) {
      if (p.method === 'cash' || p.method === 'upi' || p.method === 'card' || p.method === 'credit') {
        payments[p.method] = roundCurrency(payments[p.method] + Number(p.amount));
      }
    }

    return {
      id: String(r.id),
      businessId: String(r.business_id),
      invoiceNo: String(r.invoice_no),
      customerId: r.customer_id ? String(r.customer_id) : null,
      customerName: r.customer_name ? String(r.customer_name) : 'Walk-in Customer',
      subtotal: Number(r.subtotal),
      discount: Number(r.discount),
      taxAmount: Number(r.tax_amount),
      totalAmount: Number(r.total_amount),
      paymentStatus: r.payment_status as Sale['paymentStatus'],
      payments,
      items,
      notes: String(r.notes || ''),
      createdAt: String(r.created_at),
    };
  });
}

export function createSaleTransaction(params: {
  businessId: string;
  userId: string;
  customerId?: string | null;
  customerName?: string;
  items: SaleItem[];
  discount: number;
  taxRatePercent?: number;
  payments: PaymentSplit;
  notes?: string;
  idempotencyKey?: string;
}): { sale: Sale; duplicate?: boolean; lowStockTriggered: string[] } {
  const db = getDb();

  const validation = validateSaleInput(
    params.items,
    params.discount,
    params.payments,
    params.taxRatePercent || 0,
  );
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid sale input');
  }

  const key =
    params.idempotencyKey ||
    generateDuplicateFingerprint(
      params.businessId,
      'sale',
      params.items.map((i) => `${i.productName}:${i.quantity}`).join('|'),
      validation.totalAmount,
    );

  const existing = db
    .prepare('SELECT id FROM sales WHERE idempotency_key = ?')
    .get(key) as { id: string } | undefined;
  if (existing) {
    const all = getSalesForBusiness(params.businessId);
    const found = all.find((s) => s.id === existing.id);
    if (found) {
      return { sale: found, duplicate: true, lowStockTriggered: [] };
    }
  }

  const now = new Date().toISOString();
  const saleId = `sale-${crypto.randomUUID().slice(0, 10)}`;
  const countRow = db
    .prepare('SELECT COUNT(*) as cnt FROM sales WHERE business_id = ?')
    .get(params.businessId) as { cnt: number };
  const invoiceNo = `VV-${1001 + Number(countRow.cnt) + Math.floor(Math.random() * 5)}`;
  const lowStockTriggered: string[] = [];

  withTransaction(db, () => {
    let resolvedCustomerId = params.customerId || null;
    let resolvedCustomerName = params.customerName || 'Walk-in Customer';
    let resolvedCustomerPhone = '';

    if (resolvedCustomerId) {
      const cust = db
        .prepare('SELECT id, name, phone, outstanding_balance, total_spent FROM customers WHERE id = ? AND business_id = ?')
        .get(resolvedCustomerId, params.businessId) as
        | { id: string; name: string; phone: string; outstanding_balance: number; total_spent: number }
        | undefined;
      if (!cust) throw new Error('Selected customer does not belong to this business.');
      resolvedCustomerName = cust.name;
      resolvedCustomerPhone = cust.phone;
    } else if (params.customerName && params.customerName.trim() && params.customerName !== 'Walk-in Customer') {
      const match = db
        .prepare('SELECT id, name, phone FROM customers WHERE business_id = ? AND LOWER(name) LIKE ?')
        .get(params.businessId, `%${params.customerName.trim().toLowerCase()}%`) as
        | { id: string; name: string; phone: string }
        | undefined;
      if (match) {
        resolvedCustomerId = match.id;
        resolvedCustomerName = match.name;
        resolvedCustomerPhone = match.phone;
      } else {
        resolvedCustomerId = `cust-${crypto.randomUUID().slice(0, 10)}`;
        resolvedCustomerName = params.customerName.trim();
        db.prepare(`
          INSERT INTO customers (id, business_id, name, phone, email, segment, credit_limit, total_spent, outstanding_balance, last_purchase_at, created_at)
          VALUES (?, ?, ?, '', '', 'new', 5000, 0, 0, ?, ?)
        `).run(resolvedCustomerId, params.businessId, resolvedCustomerName, now, now);
      }
    }

    if (params.payments.credit > 0 && !resolvedCustomerId) {
      throw new Error('A customer must be selected when recording a credit (udhaar) payment.');
    }

    // Verify & decrement product stock
    for (const item of params.items) {
      if (item.productId) {
        const prod = db
          .prepare('SELECT id, name, stock_qty, min_stock_level FROM products WHERE id = ? AND business_id = ?')
          .get(item.productId, params.businessId) as
          | { id: string; name: string; stock_qty: number; min_stock_level: number }
          | undefined;
        if (!prod) {
          throw new Error(`Product "${item.productName}" not found in this business inventory.`);
        }
        if (prod.stock_qty < item.quantity) {
          throw new Error(`Insufficient stock for "${prod.name}" (available: ${prod.stock_qty}, requested: ${item.quantity}).`);
        }
        const nextQty = roundCurrency(prod.stock_qty - item.quantity);
        db.prepare('UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ?').run(nextQty, now, prod.id);
        db.prepare(`
          INSERT INTO inventory_movements (id, business_id, product_id, delta_qty, reason, reference_id, created_at)
          VALUES (?, ?, ?, ?, 'sale', ?, ?)
        `).run(`mov-${crypto.randomUUID().slice(0, 10)}`, params.businessId, prod.id, -item.quantity, saleId, now);

        if (nextQty <= prod.min_stock_level) {
          lowStockTriggered.push(prod.name);
          db.prepare(`
            INSERT INTO notifications (id, business_id, severity, title, message, is_read, created_at)
            VALUES (?, ?, 'warning', ?, ?, 0, ?)
          `).run(
            `notif-${crypto.randomUUID().slice(0, 10)}`,
            params.businessId,
            `Low Stock: ${prod.name}`,
            `${prod.name} dropped to ${nextQty} units (threshold ${prod.min_stock_level}).`,
            now,
          );
        }
      }
    }

    db.prepare(`
      INSERT INTO sales (id, business_id, invoice_no, customer_id, subtotal, discount, tax_amount, total_amount, payment_status, idempotency_key, notes, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      saleId,
      params.businessId,
      invoiceNo,
      resolvedCustomerId,
      validation.subtotal,
      validation.discount,
      validation.taxAmount,
      validation.totalAmount,
      validation.paymentStatus,
      key,
      params.notes || '',
      params.userId,
      now,
    );

    const itemStmt = db.prepare(`
      INSERT INTO sale_items (id, sale_id, product_id, product_name, quantity, unit_price, line_total)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const item of params.items) {
      itemStmt.run(
        `si-${crypto.randomUUID().slice(0, 10)}`,
        saleId,
        item.productId || null,
        item.productName,
        item.quantity,
        item.unitPrice,
        roundCurrency(item.quantity * item.unitPrice),
      );
    }

    const payStmt = db.prepare(`
      INSERT INTO payments (id, business_id, sale_id, customer_id, credit_id, method, amount, reference_no, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const methods: (keyof PaymentSplit)[] = ['cash', 'upi', 'card', 'credit'];
    for (const m of methods) {
      const amt = roundCurrency(Number(params.payments[m] || 0));
      if (amt > 0) {
        payStmt.run(
          `pay-${crypto.randomUUID().slice(0, 10)}`,
          params.businessId,
          saleId,
          resolvedCustomerId,
          null,
          m,
          amt,
          m === 'upi' ? `UPI-${invoiceNo}` : '',
          now,
        );
      }
    }

    if (resolvedCustomerId) {
      const custRow = db
        .prepare('SELECT total_spent, outstanding_balance, credit_limit FROM customers WHERE id = ?')
        .get(resolvedCustomerId) as { total_spent: number; outstanding_balance: number; credit_limit: number };
      const creditAmt = roundCurrency(Number(params.payments.credit || 0));
      let nextBal = Number(custRow.outstanding_balance);
      if (creditAmt > 0) {
        const creditRes = validateCreditTransaction(creditAmt, 'credit_given', nextBal, custRow.credit_limit);
        nextBal = creditRes.newBalance;
        db.prepare(`
          INSERT INTO credit_ledger (id, business_id, customer_id, entry_type, amount, balance_after, description, due_date, idempotency_key, created_at)
          VALUES (?, ?, ?, 'credit_given', ?, ?, ?, ?, ?, ?)
        `).run(
          `cred-${crypto.randomUUID().slice(0, 10)}`,
          params.businessId,
          resolvedCustomerId,
          creditAmt,
          nextBal,
          `Sale ${invoiceNo} udhaar component`,
          null,
          `${key}-credit`,
          now,
        );
      }
      db.prepare(`
        UPDATE customers
        SET total_spent = ?, outstanding_balance = ?, last_purchase_at = ?
        WHERE id = ?
      `).run(roundCurrency(Number(custRow.total_spent) + validation.totalAmount), nextBal, now, resolvedCustomerId);
    }

    db.prepare(`
      INSERT INTO invoices (id, business_id, sale_id, invoice_no, customer_name, customer_phone, subtotal, tax_amount, total_amount, issued_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `inv-${crypto.randomUUID().slice(0, 10)}`,
      params.businessId,
      saleId,
      invoiceNo,
      resolvedCustomerName,
      resolvedCustomerPhone,
      validation.subtotal,
      validation.taxAmount,
      validation.totalAmount,
      now,
    );
  });

  const created = getSalesForBusiness(params.businessId).find((s) => s.id === saleId)!;
  return { sale: created, lowStockTriggered };
}

export function createCreditOrRepaymentTransaction(params: {
  businessId: string;
  customerId?: string;
  customerName?: string;
  entryType: 'credit_given' | 'payment_received';
  amount: number;
  paymentMethod?: 'cash' | 'upi' | 'card';
  description?: string;
  dueDate?: string | null;
  createdAt?: string;
  idempotencyKey?: string;
}): {
  entryId: string;
  customerId: string;
  customerName: string;
  previousBalance: number;
  newBalance: number;
  anomalyWarning?: string;
  duplicate?: boolean;
} {
  const db = getDb();
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    throw new Error('Amount must be greater than zero.');
  }

  const ts = params.createdAt || new Date().toISOString();

  return withTransaction(db, () => {
    let customerRow:
      | { id: string; name: string; outstanding_balance: number; credit_limit: number }
      | undefined;

    if (params.customerId) {
      customerRow = db
        .prepare('SELECT id, name, outstanding_balance, credit_limit FROM customers WHERE id = ? AND business_id = ?')
        .get(params.customerId, params.businessId) as typeof customerRow;
    } else if (params.customerName) {
      const search = params.customerName.trim().toLowerCase();
      customerRow = db
        .prepare('SELECT id, name, outstanding_balance, credit_limit FROM customers WHERE business_id = ? AND LOWER(name) LIKE ?')
        .get(params.businessId, `%${search}%`) as typeof customerRow;

      if (!customerRow) {
        const newCustId = `cust-${crypto.randomUUID().slice(0, 10)}`;
        db.prepare(`
          INSERT INTO customers (id, business_id, name, phone, email, segment, credit_limit, total_spent, outstanding_balance, last_purchase_at, created_at)
          VALUES (?, ?, ?, '', '', 'new', 5000, 0, 0, ?, ?)
        `).run(newCustId, params.businessId, params.customerName.trim(), ts, ts);
        customerRow = {
          id: newCustId,
          name: params.customerName.trim(),
          outstanding_balance: 0,
          credit_limit: 5000,
        };
      }
    }

    if (!customerRow) {
      throw new Error('Customer not found for credit ledger entry.');
    }

    const key =
      params.idempotencyKey ||
      generateDuplicateFingerprint(params.businessId, params.entryType, customerRow.id, params.amount);

    const existing = db
      .prepare('SELECT id, balance_after FROM credit_ledger WHERE idempotency_key = ?')
      .get(key) as { id: string; balance_after: number } | undefined;

    if (existing) {
      return {
        entryId: existing.id,
        customerId: customerRow.id,
        customerName: customerRow.name,
        previousBalance: Number(customerRow.outstanding_balance),
        newBalance: Number(existing.balance_after),
        duplicate: true,
      };
    }

    const avgRow = db
      .prepare('SELECT AVG(amount) as avg_amt FROM credit_ledger WHERE business_id = ? AND entry_type = ?')
      .get(params.businessId, 'credit_given') as { avg_amt: number | null };

    const check = validateCreditTransaction(
      params.amount,
      params.entryType,
      Number(customerRow.outstanding_balance),
      Number(customerRow.credit_limit),
      avgRow.avg_amt || 600,
    );

    if (!check.valid) {
      throw new Error(check.error || 'Invalid credit transaction');
    }

    const entryId = `cred-${crypto.randomUUID().slice(0, 10)}`;
    db.prepare(`
      INSERT INTO credit_ledger (id, business_id, customer_id, entry_type, amount, balance_after, description, due_date, idempotency_key, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      entryId,
      params.businessId,
      customerRow.id,
      params.entryType,
      roundCurrency(params.amount),
      check.newBalance,
      params.description || (params.entryType === 'credit_given' ? 'Udhaar credit entry' : 'Repayment received'),
      params.dueDate || null,
      key,
      ts,
    );

    db.prepare('UPDATE customers SET outstanding_balance = ? WHERE id = ?').run(check.newBalance, customerRow.id);

    if (params.entryType === 'payment_received') {
      db.prepare(`
        INSERT INTO payments (id, business_id, sale_id, customer_id, credit_id, method, amount, reference_no, created_at)
        VALUES (?, ?, NULL, ?, ?, ?, ?, '', ?)
      `).run(
        `pay-${crypto.randomUUID().slice(0, 10)}`,
        params.businessId,
        customerRow.id,
        entryId,
        params.paymentMethod || 'cash',
        roundCurrency(params.amount),
        ts,
      );
    }

    if (check.anomalyWarning) {
      db.prepare(`
        INSERT INTO notifications (id, business_id, severity, title, message, is_read, created_at)
        VALUES (?, ?, 'warning', ?, ?, 0, ?)
      `).run(
        `notif-${crypto.randomUUID().slice(0, 10)}`,
        params.businessId,
        `Credit Alert: ${customerRow.name}`,
        check.anomalyWarning,
        ts,
      );
    }

    return {
      entryId,
      customerId: customerRow.id,
      customerName: customerRow.name,
      previousBalance: Number(customerRow.outstanding_balance),
      newBalance: check.newBalance,
      anomalyWarning: check.anomalyWarning,
    };
  });
}

export function getDashboardSummary(businessId: string, rangeDays = 30): DashboardSummary {
  const db = getDb();
  const todayStr = new Date().toISOString().slice(0, 10);
  const yestDate = new Date();
  yestDate.setDate(yestDate.getDate() - 1);
  const yesterdayStr = yestDate.toISOString().slice(0, 10);

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - rangeDays);
  const cutoffIso = cutoffDate.toISOString();

  const sales = getSalesForBusiness(businessId);
  const todaySalesList = sales.filter((s) => s.createdAt.slice(0, 10) === todayStr);
  const yesterdaySalesList = sales.filter((s) => s.createdAt.slice(0, 10) === yesterdayStr);
  const periodSales = sales.filter((s) => s.createdAt >= cutoffIso);

  const todaySales = roundCurrency(todaySalesList.reduce((sum, s) => sum + s.totalAmount, 0));
  const yesterdaySales = roundCurrency(yesterdaySalesList.reduce((sum, s) => sum + s.totalAmount, 0));
  const monthlyRevenue = roundCurrency(periodSales.reduce((sum, s) => sum + s.totalAmount, 0));

  const custRows = db
    .prepare('SELECT * FROM customers WHERE business_id = ? ORDER BY outstanding_balance DESC')
    .all(businessId) as Record<string, unknown>[];
  const customers = custRows.map(mapCustomerRow);
  const outstandingUdhaar = roundCurrency(customers.reduce((sum, c) => sum + c.outstandingBalance, 0));
  const overdueCustomers = customers.filter((c) => c.outstandingBalance > 0).slice(0, 6);

  const expRows = db
    .prepare('SELECT amount, expense_date, created_at FROM expenses WHERE business_id = ? AND created_at >= ?')
    .all(businessId, cutoffIso) as { amount: number; expense_date: string; created_at: string }[];
  const totalExpenses = roundCurrency(expRows.reduce((sum, e) => sum + Number(e.amount), 0));

  const prodRows = db
    .prepare('SELECT * FROM products WHERE business_id = ? AND is_active = 1 ORDER BY stock_qty ASC')
    .all(businessId) as Record<string, unknown>[];
  const products = prodRows.map(mapProductRow);
  const invValue = computeInventoryValue(products);
  const lowStockProducts = products.filter((p) => p.stockQty <= p.minStockLevel);

  // Payment distribution
  const payDistRows = db
    .prepare('SELECT method, SUM(amount) as total FROM payments WHERE business_id = ? AND created_at >= ? GROUP BY method')
    .all(businessId, cutoffIso) as { method: string; total: number }[];
  const paymentDistribution = ['cash', 'upi', 'card', 'credit'].map((m) => ({
    method: m.toUpperCase(),
    amount: roundCurrency(Number(payDistRows.find((r) => r.method === m)?.total || 0)),
  }));

  // 7-day Sales vs Expenses chart
  const salesTrend: { date: string; sales: number; expenses: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    const daySales = roundCurrency(
      sales.filter((s) => s.createdAt.slice(0, 10) === key).reduce((acc, s) => acc + s.totalAmount, 0),
    );
    const dayExp = roundCurrency(
      expRows.filter((e) => e.expense_date === key || e.created_at.slice(0, 10) === key).reduce((acc, e) => acc + Number(e.amount), 0),
    );
    salesTrend.push({ date: label, sales: daySales, expenses: dayExp });
  }

  // Top products
  const topProdRows = db
    .prepare(
      `SELECT si.product_name as name, SUM(si.quantity) as qty, SUM(si.line_total) as revenue
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       WHERE s.business_id = ?
       GROUP BY si.product_name
       ORDER BY revenue DESC
       LIMIT 6`,
    )
    .all(businessId) as { name: string; qty: number; revenue: number }[];

  // Recent agent activities
  const actRows = db
    .prepare('SELECT * FROM agent_activities WHERE business_id = ? ORDER BY created_at DESC LIMIT 8')
    .all(businessId) as Record<string, unknown>[];

  // Cost of goods estimate using average product margin (~20% gross margin if cost unknown, or real cost)
  const cogsApprox = roundCurrency(monthlyRevenue * 0.72);
  const estimatedProfit = roundCurrency(monthlyRevenue - cogsApprox - totalExpenses);

  return {
    todaySales,
    todayTransactions: todaySalesList.length,
    yesterdaySales,
    monthlyRevenue,
    outstandingUdhaar,
    totalExpenses,
    estimatedProfit,
    lowStockCount: invValue.lowStockCount,
    inventoryValue: invValue.totalRetailValue,
    salesTrend,
    paymentDistribution,
    topProducts: topProdRows.map((t) => ({
      name: t.name,
      qty: Number(t.qty),
      revenue: roundCurrency(Number(t.revenue)),
    })),
    recentSales: sales.slice(0, 8),
    lowStockProducts,
    overdueCustomers,
    recentAgentActivities: actRows.map((a) => ({
      id: String(a.id),
      businessId: String(a.business_id),
      workflowId: String(a.workflow_id),
      agentId: a.agent_id as DashboardSummary['recentAgentActivities'][number]['agentId'],
      agentName: String(a.agent_name),
      action: String(a.action),
      inputSummary: String(a.input_summary),
      outputSummary: String(a.output_summary),
      status: a.status as 'completed' | 'awaiting_confirmation' | 'error',
      durationMs: Number(a.duration_ms),
      createdAt: String(a.created_at),
    })),
  };
}

export function getReorderIntelForBusiness(businessId: string) {
  const db = getDb();
  const prodRows = db
    .prepare('SELECT * FROM products WHERE business_id = ? AND is_active = 1')
    .all(businessId) as Record<string, unknown>[];
  const products = prodRows.map(mapProductRow);

  const velocityRows = db
    .prepare(
      `SELECT si.product_id as productId, SUM(si.quantity) as soldQty
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       WHERE s.business_id = ? AND si.product_id IS NOT NULL
       GROUP BY si.product_id`,
    )
    .all(businessId) as { productId: string; soldQty: number }[];

  const salesByProductId: Record<string, number> = {};
  for (const row of velocityRows) {
    salesByProductId[row.productId] = Number(row.soldQty);
  }

  return computeReorderRecommendations(products, salesByProductId, 14);
}
