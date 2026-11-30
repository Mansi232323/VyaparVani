import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

let dbInstance: DatabaseSync | null = null;

export function getDbPath(): string {
  return process.env.DATABASE_PATH || path.resolve(process.cwd(), 'data', 'vyaparvani.db');
}

export function getDb(customPath?: string): DatabaseSync {
  if (dbInstance && !customPath) {
    return dbInstance;
  }

  const targetPath = customPath || getDbPath();
  if (targetPath !== ':memory:') {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new DatabaseSync(targetPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);

  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'owner',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS businesses (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      gstin TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      address TEXT DEFAULT '',
      language TEXT NOT NULL DEFAULT 'hinglish',
      currency TEXT NOT NULL DEFAULT 'INR',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS business_settings (
      business_id TEXT PRIMARY KEY,
      daily_purchase_budget REAL NOT NULL DEFAULT 15000,
      tax_rate REAL NOT NULL DEFAULT 0,
      low_stock_alert INTEGER NOT NULL DEFAULT 1,
      whatsapp_enabled INTEGER NOT NULL DEFAULT 1,
      voice_language TEXT NOT NULL DEFAULT 'hinglish',
      auto_speak INTEGER NOT NULL DEFAULT 1,
      upi_id TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      sku TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      unit TEXT NOT NULL DEFAULT 'pcs',
      cost_price REAL NOT NULL DEFAULT 0,
      selling_price REAL NOT NULL DEFAULT 0,
      tax_rate REAL NOT NULL DEFAULT 0,
      stock_qty REAL NOT NULL DEFAULT 0,
      min_stock_level REAL NOT NULL DEFAULT 5,
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS inventory_movements (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      delta_qty REAL NOT NULL,
      reason TEXT NOT NULL,
      reference_id TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      segment TEXT NOT NULL DEFAULT 'regular',
      credit_limit REAL NOT NULL DEFAULT 5000,
      total_spent REAL NOT NULL DEFAULT 0,
      outstanding_balance REAL NOT NULL DEFAULT 0,
      last_purchase_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sales (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      invoice_no TEXT NOT NULL,
      customer_id TEXT,
      subtotal REAL NOT NULL,
      discount REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'paid',
      idempotency_key TEXT UNIQUE,
      notes TEXT DEFAULT '',
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sale_items (
      id TEXT PRIMARY KEY,
      sale_id TEXT NOT NULL,
      product_id TEXT,
      product_name TEXT NOT NULL,
      quantity REAL NOT NULL,
      unit_price REAL NOT NULL,
      line_total REAL NOT NULL,
      FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      sale_id TEXT,
      customer_id TEXT,
      credit_id TEXT,
      method TEXT NOT NULL,
      amount REAL NOT NULL,
      reference_no TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS credit_ledger (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      entry_type TEXT NOT NULL,
      amount REAL NOT NULL,
      balance_after REAL NOT NULL,
      description TEXT DEFAULT '',
      due_date TEXT,
      idempotency_key TEXT UNIQUE,
      created_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'cash',
      supplier_id TEXT,
      expense_date TEXT NOT NULL,
      idempotency_key TEXT UNIQUE,
      created_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT DEFAULT '',
      category TEXT DEFAULT '',
      address TEXT DEFAULT '',
      outstanding_payable REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      supplier_id TEXT NOT NULL,
      items_json TEXT NOT NULL,
      total_amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      whatsapp_draft TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      sale_id TEXT NOT NULL,
      invoice_no TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT DEFAULT '',
      subtotal REAL NOT NULL,
      tax_amount REAL NOT NULL,
      total_amount REAL NOT NULL,
      issued_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'info',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS agent_activities (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      workflow_id TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      agent_name TEXT NOT NULL,
      action TEXT NOT NULL,
      input_summary TEXT DEFAULT '',
      output_summary TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'completed',
      duration_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sync_queue (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      client_tx_id TEXT NOT NULL UNIQUE,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'synced',
      synced_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS restaurant_tables (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      table_number INTEGER NOT NULL,
      seats INTEGER NOT NULL DEFAULT 4,
      status TEXT NOT NULL DEFAULT 'available',
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS restaurant_orders (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      table_id TEXT NOT NULL,
      table_number INTEGER NOT NULL,
      items_json TEXT NOT NULL,
      total_amount REAL NOT NULL,
      kitchen_status TEXT NOT NULL DEFAULT 'pending',
      payment_status TEXT NOT NULL DEFAULT 'unpaid',
      created_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS boutique_variants (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      product_id TEXT,
      garment_name TEXT NOT NULL,
      size TEXT NOT NULL,
      color TEXT NOT NULL,
      fabric TEXT NOT NULL DEFAULT 'Cotton',
      price REAL NOT NULL,
      stock_qty INTEGER NOT NULL DEFAULT 0,
      customer_name TEXT DEFAULT '',
      measurements_json TEXT DEFAULT '{}',
      alteration_status TEXT NOT NULL DEFAULT 'none',
      order_status TEXT NOT NULL DEFAULT 'catalogue',
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS customer_feedback (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      customer_id TEXT,
      customer_name TEXT NOT NULL,
      rating INTEGER NOT NULL,
      sentiment TEXT NOT NULL DEFAULT 'positive',
      category TEXT NOT NULL DEFAULT 'store',
      comment TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      source TEXT NOT NULL DEFAULT 'manual',
      created_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
    );
  `);

  // Safe migration for existing SQLite databases missing upi_id column
  const bsCols = db.prepare('PRAGMA table_info(business_settings)').all() as { name: string }[];
  if (!bsCols.some((c) => c.name === 'upi_id')) {
    db.exec("ALTER TABLE business_settings ADD COLUMN upi_id TEXT NOT NULL DEFAULT '';");
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export function ensureDemoSeeded(db: DatabaseSync): void {
  const existing = db.prepare('SELECT id FROM users WHERE id = ?').get('demo-user-1') as
    | { id: string }
    | undefined;
  if (!existing) {
    seedDemoData(db);
    return;
  }

  // Ensure existing demo DB gets new demo UPI IDs & feedback rows after schema upgrade
  const kiranaSettings = db
    .prepare("SELECT upi_id FROM business_settings WHERE business_id = 'biz-kirana-demo'")
    .get() as { upi_id?: string } | undefined;
  if (kiranaSettings && !kiranaSettings.upi_id) {
    db.prepare("UPDATE business_settings SET upi_id = 'sharmakirna@okaxis' WHERE business_id = 'biz-kirana-demo' AND upi_id = ''").run();
    db.prepare("UPDATE business_settings SET upi_id = 'kalakriti@okicici' WHERE business_id = 'biz-boutique-demo' AND upi_id = ''").run();
    db.prepare("UPDATE business_settings SET upi_id = 'annapurna@okhdfcbank' WHERE business_id = 'biz-restaurant-demo' AND upi_id = ''").run();
  }

  const fbCount = db.prepare("SELECT COUNT(*) as c FROM customer_feedback WHERE business_id = 'biz-kirana-demo'").get() as { c: number };
  if (fbCount.c === 0) {
    seedDemoFeedback(db);
  }
}

export function resetDemoData(db: DatabaseSync): void {
  withTransaction(db, () => {
    db.prepare('DELETE FROM businesses WHERE is_demo = 1').run();
    db.prepare('DELETE FROM users WHERE id = ?').run('demo-user-1');
    seedDemoDataInternal(db);
  });
}

export function seedDemoData(db: DatabaseSync): void {
  withTransaction(db, () => {
    seedDemoDataInternal(db);
  });
}

function isoDaysAgo(daysAgo: number, hour = 11, minute = 0): string {
  const nowMs = Date.now();
  const d = new Date(nowMs);
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  if (daysAgo === 0 && d.getTime() > nowMs - 60_000) {
    // Keep same-day seeded entries strictly prior to runtime "now" while preserving hour order
    return new Date(nowMs - Math.max(2, (24 - hour) * 5 + (60 - minute)) * 60_000).toISOString();
  }
  return d.toISOString();
}

function dateDaysAgo(daysAgo: number): string {
  return isoDaysAgo(daysAgo).slice(0, 10);
}

function seedDemoDataInternal(db: DatabaseSync): void {
  const now = new Date().toISOString();
  const demoUserId = 'demo-user-1';
  const passwordHash = hashPassword('Demo@1234');

  db.prepare(`
    INSERT OR IGNORE INTO users (id, name, email, phone, password_hash, role, is_demo, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(demoUserId, 'Arjun Sharma', 'arjun@vyaparvani.in', '+91 98110 45210', passwordHash, 'owner', 1, now);

  // 1. Kirana Business
  const kiranaId = 'biz-kirana-demo';
  const boutiqueId = 'biz-boutique-demo';
  const restaurantId = 'biz-restaurant-demo';

  const insertBiz = db.prepare(`
    INSERT INTO businesses (id, owner_id, name, type, gstin, phone, address, language, currency, is_demo, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertBiz.run(kiranaId, demoUserId, 'Sharma Kirana & General Store', 'kirana', '07AABCS1429B1Z5', '+91 98110 45210', 'Shop 14, Lajpat Nagar Market, New Delhi', 'hinglish', 'INR', 1, now);
  insertBiz.run(boutiqueId, demoUserId, 'KalaKriti Ethnic Boutique', 'boutique', '07AABCK9912L1Z2', '+91 98110 45211', 'B-22, Hauz Khas Enclave, New Delhi', 'hinglish', 'INR', 1, now);
  insertBiz.run(restaurantId, demoUserId, 'Annapurna Spice Kitchen', 'restaurant', '07AABCA7731R1Z9', '+91 98110 45212', 'SCO 8, Sector 18, Noida', 'hinglish', 'INR', 1, now);

  const insertSettings = db.prepare(`
    INSERT INTO business_settings (business_id, daily_purchase_budget, tax_rate, low_stock_alert, whatsapp_enabled, voice_language, auto_speak, upi_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertSettings.run(kiranaId, 18000, 0, 1, 1, 'hinglish', 1, 'sharmakirna@okaxis');
  insertSettings.run(boutiqueId, 35000, 5, 1, 1, 'hinglish', 1, 'kalakriti@okicici');
  insertSettings.run(restaurantId, 20000, 5, 1, 1, 'hinglish', 1, 'annapurna@okhdfcbank');

  // Kirana Products (18 items, with 4 low-stock items)
  const insertProduct = db.prepare(`
    INSERT INTO products (id, business_id, sku, name, category, unit, cost_price, selling_price, tax_rate, stock_qty, min_stock_level, is_active, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const kiranaProducts = [
    ['prod-k1', 'KIR-001', 'Amul Milk 500ml', 'Dairy', 'packet', 28, 33, 0, 7, 20],
    ['prod-k2', 'KIR-002', 'Tata Salt 1kg', 'Staples', 'packet', 22, 28, 0, 64, 15],
    ['prod-k3', 'KIR-003', 'Aashirvaad Atta 10kg', 'Flour & Grains', 'bag', 395, 445, 0, 18, 8],
    ['prod-k4', 'KIR-004', 'Fortune Mustard Oil 1L', 'Edible Oil', 'bottle', 142, 168, 5, 4, 12],
    ['prod-k5', 'KIR-005', 'India Gate Basmati Rice 5kg', 'Flour & Grains', 'bag', 480, 560, 0, 5, 10],
    ['prod-k6', 'KIR-006', 'Toor Dal Premium 1kg', 'Pulses', 'packet', 138, 165, 0, 26, 10],
    ['prod-k7', 'KIR-007', 'Parle-G Gold Biscuits', 'Snacks', 'packet', 8, 10, 5, 95, 25],
    ['prod-k8', 'KIR-008', 'Maggi Masala Noodles Pack', 'Instant Food', 'packet', 11, 14, 12, 82, 25],
    ['prod-k9', 'KIR-009', 'Red Label Tea 500g', 'Beverages', 'box', 215, 255, 5, 14, 8],
    ['prod-k10', 'KIR-010', 'Surf Excel Quick Wash 1kg', 'Home Care', 'packet', 190, 225, 18, 9, 12],
    ['prod-k11', 'KIR-011', 'Amul Butter 100g', 'Dairy', 'pack', 48, 58, 12, 22, 10],
    ['prod-k12', 'KIR-012', 'Madhur Sugar 1kg', 'Staples', 'packet', 42, 50, 0, 40, 15],
    ['prod-k13', 'KIR-013', 'Nescafe Classic 50g', 'Beverages', 'jar', 145, 175, 18, 11, 6],
    ['prod-k14', 'KIR-014', 'Dettol Antiseptic Soap', 'Personal Care', 'bar', 32, 40, 18, 35, 12],
    ['prod-k15', 'KIR-015', 'MDH Garam Masala 100g', 'Spices', 'box', 68, 86, 5, 24, 10],
    ['prod-k16', 'KIR-016', 'Cadbury Dairy Milk', 'Confectionery', 'bar', 16, 20, 18, 48, 15],
    ['prod-k17', 'KIR-017', 'Tata Sampann Moong Dal 1kg', 'Pulses', 'packet', 124, 150, 0, 19, 8],
    ['prod-k18', 'KIR-018', 'Bisleri Water 1L', 'Beverages', 'bottle', 13, 20, 12, 56, 24],
  ] as const;

  for (const [id, sku, name, category, unit, cost, sell, tax, qty, min] of kiranaProducts) {
    insertProduct.run(id, kiranaId, sku, name, category, unit, cost, sell, tax, qty, min, now);
  }

  // Boutique Products (4 items)
  insertProduct.run('prod-b1', boutiqueId, 'BTQ-001', 'Blue Kurti', 'Ethnic Wear', 'pcs', 850, 1490, 5, 12, 5, now);
  insertProduct.run('prod-b2', boutiqueId, 'BTQ-002', 'Banarasi Silk Saree', 'Sarees', 'pcs', 3400, 5990, 5, 4, 3, now);
  insertProduct.run('prod-b3', boutiqueId, 'BTQ-003', 'Chikankari Kurta Set', 'Festive', 'set', 1450, 2450, 5, 9, 4, now);
  insertProduct.run('prod-b4', boutiqueId, 'BTQ-004', 'Embroidered Organza Dupatta', 'Accessories', 'pcs', 420, 790, 5, 15, 5, now);

  // Restaurant Menu Products (6 items)
  insertProduct.run('prod-r1', restaurantId, 'RST-001', 'Paneer Butter Masala', 'Main Course', 'plate', 110, 260, 5, 40, 10, now);
  insertProduct.run('prod-r2', restaurantId, 'RST-002', 'Masala Dosa', 'South Indian', 'plate', 45, 140, 5, 55, 15, now);
  insertProduct.run('prod-r3', restaurantId, 'RST-003', 'Veg Dum Biryani', 'Rice', 'bowl', 90, 220, 5, 35, 10, now);
  insertProduct.run('prod-r4', restaurantId, 'RST-004', 'Butter Naan', 'Breads', 'pcs', 18, 55, 5, 90, 25, now);
  insertProduct.run('prod-r5', restaurantId, 'RST-005', 'Dal Tadka', 'Main Course', 'bowl', 65, 180, 5, 45, 12, now);
  insertProduct.run('prod-r6', restaurantId, 'RST-006', 'Filter Coffee', 'Beverages', 'cup', 22, 70, 5, 80, 20, now);

  // 12 Customers across Kirana + Boutique + Restaurant
  const insertCust = db.prepare(`
    INSERT INTO customers (id, business_id, name, phone, email, segment, credit_limit, total_spent, outstanding_balance, last_purchase_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const kiranaCustomers = [
    ['cust-k1', 'Ramesh Kumar', '+91 98102 33110', 'ramesh.k@example.in', 'regular', 5000, 14200, 1250, 1],
    ['cust-k2', 'Sita Devi', '+91 98103 44221', 'sita.d@example.in', 'vip', 8000, 22450, 650, 0],
    ['cust-k3', 'Priya Sharma', '+91 98104 55332', 'priya.s@example.in', 'vip', 6000, 18900, 0, 0],
    ['cust-k4', 'Vikram Patel', '+91 98105 66443', 'vikram.p@example.in', 'at_risk', 3000, 9400, 2150, 5],
    ['cust-k5', 'Sunita Verma', '+91 98106 77554', 'sunita.v@example.in', 'regular', 4000, 7650, 420, 2],
    ['cust-k6', 'Rahul Gupta', '+91 98107 88665', 'rahul.g@example.in', 'regular', 5000, 11300, 0, 1],
    ['cust-k7', 'Meena Joshi', '+91 98108 99776', 'meena.j@example.in', 'new', 2500, 1850, 380, 3],
    ['cust-k8', 'Amit Tiwari', '+91 98109 11887', 'amit.t@example.in', 'regular', 5000, 8900, 0, 4],
    ['cust-k9', 'Kavita Singh', '+91 98111 22998', 'kavita.s@example.in', 'vip', 10000, 26700, 950, 1],
    ['cust-k10', 'Suresh Yadav', '+91 98112 33009', 'suresh.y@example.in', 'at_risk', 3500, 6100, 1600, 6],
  ] as const;

  for (const [id, name, phone, email, seg, limit, spent, bal, daysAgo] of kiranaCustomers) {
    insertCust.run(id, kiranaId, name, phone, email, seg, limit, spent, bal, isoDaysAgo(daysAgo, 15, 20), now);
  }

  insertCust.run('cust-b1', boutiqueId, 'Ananya Kapoor', '+91 98201 12345', 'ananya@example.in', 'vip', 15000, 24500, 1500, isoDaysAgo(1), now);
  insertCust.run('cust-b2', boutiqueId, 'Ritu Malhotra', '+91 98202 23456', 'ritu@example.in', 'regular', 10000, 9800, 0, isoDaysAgo(2), now);
  insertCust.run('cust-r1', restaurantId, 'Karan Mehra', '+91 98301 34567', 'karan@example.in', 'vip', 5000, 8400, 0, isoDaysAgo(0), now);
  insertCust.run('cust-r2', restaurantId, 'Pooja Nair', '+91 98302 45678', 'pooja@example.in', 'regular', 3000, 4200, 0, isoDaysAgo(1), now);

  // Suppliers (Kirana + Boutique + Restaurant)
  const insertSupplier = db.prepare(`
    INSERT INTO suppliers (id, business_id, name, phone, category, address, outstanding_payable, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertSupplier.run('sup-k1', kiranaId, 'Mahajan Dairy & Cold Chain', '+91 98180 11223', 'Dairy & Beverages', 'Okhla Mandi, New Delhi', 4200, now);
  insertSupplier.run('sup-k2', kiranaId, 'Gupta Wholesale Traders', '+91 98181 22334', 'Grains, Oil & Staples', 'Khari Baoli, Old Delhi', 8600, now);
  insertSupplier.run('sup-k3', kiranaId, 'Bharat FMCG Distributors', '+91 98182 33445', 'Home & Personal Care', 'Nehru Place Hub, New Delhi', 2100, now);
  insertSupplier.run('sup-b1', boutiqueId, 'Jaipur Handloom Emporium', '+91 98280 55667', 'Ethnic Fabrics', 'Johari Bazaar, Jaipur', 12000, now);
  insertSupplier.run('sup-r1', restaurantId, 'FreshFarm Produce Co.', '+91 98380 77889', 'Vegetables & Dairy', 'Azadpur Mandi, Delhi', 3400, now);

  // Seed 7 days of real Sales + SaleItems + Payments + Invoices for Kirana
  const insertSale = db.prepare(`
    INSERT INTO sales (id, business_id, invoice_no, customer_id, subtotal, discount, tax_amount, total_amount, payment_status, idempotency_key, notes, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertSaleItem = db.prepare(`
    INSERT INTO sale_items (id, sale_id, product_id, product_name, quantity, unit_price, line_total)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const insertPayment = db.prepare(`
    INSERT INTO payments (id, business_id, sale_id, customer_id, credit_id, method, amount, reference_no, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertInvoice = db.prepare(`
    INSERT INTO invoices (id, business_id, sale_id, invoice_no, customer_name, customer_phone, subtotal, tax_amount, total_amount, issued_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seededSales = [
    { id: 'sale-k1', daysAgo: 0, hour: 9, inv: 'VV-1041', custId: 'cust-k2', custName: 'Sita Devi', custPhone: '+91 98103 44221', items: [{ pid: 'prod-k3', name: 'Aashirvaad Atta 10kg', qty: 2, price: 445 }, { pid: 'prod-k1', name: 'Amul Milk 500ml', qty: 4, price: 33 }], cash: 500, upi: 522, card: 0, credit: 0 },
    { id: 'sale-k2', daysAgo: 0, hour: 10, inv: 'VV-1042', custId: 'cust-k3', custName: 'Priya Sharma', custPhone: '+91 98104 55332', items: [{ pid: 'prod-k5', name: 'India Gate Basmati Rice 5kg', qty: 1, price: 560 }, { pid: 'prod-k6', name: 'Toor Dal Premium 1kg', qty: 2, price: 165 }], cash: 0, upi: 890, card: 0, credit: 0 },
    { id: 'sale-k3', daysAgo: 0, hour: 12, inv: 'VV-1043', custId: 'cust-k6', custName: 'Rahul Gupta', custPhone: '+91 98107 88665', items: [{ pid: 'prod-k9', name: 'Red Label Tea 500g', qty: 2, price: 255 }, { pid: 'prod-k11', name: 'Amul Butter 100g', qty: 3, price: 58 }], cash: 684, upi: 0, card: 0, credit: 0 },
    { id: 'sale-k4', daysAgo: 1, hour: 11, inv: 'VV-1038', custId: 'cust-k1', custName: 'Ramesh Kumar', custPhone: '+91 98102 33110', items: [{ pid: 'prod-k4', name: 'Fortune Mustard Oil 1L', qty: 3, price: 168 }, { pid: 'prod-k2', name: 'Tata Salt 1kg', qty: 4, price: 28 }], cash: 116, upi: 0, card: 0, credit: 500 },
    { id: 'sale-k5', daysAgo: 1, hour: 17, inv: 'VV-1039', custId: 'cust-k9', custName: 'Kavita Singh', custPhone: '+91 98111 22998', items: [{ pid: 'prod-k3', name: 'Aashirvaad Atta 10kg', qty: 3, price: 445 }, { pid: 'prod-k10', name: 'Surf Excel Quick Wash 1kg', qty: 2, price: 225 }], cash: 800, upi: 985, card: 0, credit: 0 },
    { id: 'sale-k6', daysAgo: 2, hour: 14, inv: 'VV-1035', custId: 'cust-k5', custName: 'Sunita Verma', custPhone: '+91 98106 77554', items: [{ pid: 'prod-k13', name: 'Nescafe Classic 50g', qty: 2, price: 175 }, { pid: 'prod-k12', name: 'Madhur Sugar 1kg', qty: 5, price: 50 }], cash: 600, upi: 0, card: 0, credit: 0 },
    { id: 'sale-k7', daysAgo: 3, hour: 16, inv: 'VV-1032', custId: 'cust-k8', custName: 'Amit Tiwari', custPhone: '+91 98109 11887', items: [{ pid: 'prod-k5', name: 'India Gate Basmati Rice 5kg', qty: 2, price: 560 }, { pid: 'prod-k4', name: 'Fortune Mustard Oil 1L', qty: 2, price: 168 }], cash: 456, upi: 1000, card: 0, credit: 0 },
    { id: 'sale-k8', daysAgo: 4, hour: 13, inv: 'VV-1028', custId: 'cust-k2', custName: 'Sita Devi', custPhone: '+91 98103 44221', items: [{ pid: 'prod-k6', name: 'Toor Dal Premium 1kg', qty: 4, price: 165 }, { pid: 'prod-k8', name: 'Maggi Masala Noodles Pack', qty: 10, price: 14 }], cash: 800, upi: 0, card: 0, credit: 0 },
    { id: 'sale-k9', daysAgo: 5, hour: 18, inv: 'VV-1024', custId: 'cust-k4', custName: 'Vikram Patel', custPhone: '+91 98105 66443', items: [{ pid: 'prod-k3', name: 'Aashirvaad Atta 10kg', qty: 2, price: 445 }, { pid: 'prod-k17', name: 'Tata Sampann Moong Dal 1kg', qty: 3, price: 150 }], cash: 340, upi: 0, card: 0, credit: 1000 },
    { id: 'sale-k10', daysAgo: 6, hour: 15, inv: 'VV-1019', custId: 'cust-k9', custName: 'Kavita Singh', custPhone: '+91 98111 22998', items: [{ pid: 'prod-k5', name: 'India Gate Basmati Rice 5kg', qty: 3, price: 560 }, { pid: 'prod-k15', name: 'MDH Garam Masala 100g', qty: 4, price: 86 }], cash: 0, upi: 1024, card: 1000, credit: 0 },
    { id: 'sale-k11', daysAgo: 9, hour: 12, inv: 'VV-1015', custId: 'cust-k3', custName: 'Priya Sharma', custPhone: '+91 98104 55332', items: [{ pid: 'prod-k5', name: 'India Gate Basmati Rice 5kg', qty: 4, price: 560 }, { pid: 'prod-k9', name: 'Red Label Tea 500g', qty: 4, price: 255 }, { pid: 'prod-k13', name: 'Nescafe Classic 50g', qty: 4, price: 175 }], cash: 1960, upi: 2000, card: 0, credit: 0 },
    { id: 'sale-k12', daysAgo: 12, hour: 16, inv: 'VV-1012', custId: 'cust-k2', custName: 'Sita Devi', custPhone: '+91 98103 44221', items: [{ pid: 'prod-k3', name: 'Aashirvaad Atta 10kg', qty: 4, price: 445 }, { pid: 'prod-k15', name: 'MDH Garam Masala 100g', qty: 8, price: 86 }, { pid: 'prod-k18', name: 'Bisleri Water 1L', qty: 24, price: 20 }], cash: 948, upi: 2000, card: 0, credit: 0 },
    { id: 'sale-k13', daysAgo: 15, hour: 14, inv: 'VV-1009', custId: 'cust-k9', custName: 'Kavita Singh', custPhone: '+91 98111 22998', items: [{ pid: 'prod-k5', name: 'India Gate Basmati Rice 5kg', qty: 5, price: 560 }, { pid: 'prod-k13', name: 'Nescafe Classic 50g', qty: 6, price: 175 }], cash: 850, upi: 3000, card: 0, credit: 0 },
    { id: 'sale-k14', daysAgo: 18, hour: 17, inv: 'VV-1006', custId: 'cust-k1', custName: 'Ramesh Kumar', custPhone: '+91 98102 33110', items: [{ pid: 'prod-k3', name: 'Aashirvaad Atta 10kg', qty: 5, price: 445 }, { pid: 'prod-k9', name: 'Red Label Tea 500g', qty: 6, price: 255 }], cash: 1755, upi: 2000, card: 0, credit: 0 },
    { id: 'sale-k15', daysAgo: 21, hour: 11, inv: 'VV-1003', custId: 'cust-k6', custName: 'Rahul Gupta', custPhone: '+91 98107 88665', items: [{ pid: 'prod-k5', name: 'India Gate Basmati Rice 5kg', qty: 4, price: 560 }, { pid: 'prod-k15', name: 'MDH Garam Masala 100g', qty: 10, price: 86 }], cash: 1100, upi: 2000, card: 0, credit: 0 },
    { id: 'sale-k16', daysAgo: 25, hour: 13, inv: 'VV-1001', custId: 'cust-k3', custName: 'Priya Sharma', custPhone: '+91 98104 55332', items: [{ pid: 'prod-k13', name: 'Nescafe Classic 50g', qty: 6, price: 175 }, { pid: 'prod-k18', name: 'Bisleri Water 1L', qty: 30, price: 20 }, { pid: 'prod-k9', name: 'Red Label Tea 500g', qty: 5, price: 255 }], cash: 925, upi: 2000, card: 0, credit: 0 },
  ];

  for (const s of seededSales) {
    const ts = isoDaysAgo(s.daysAgo, s.hour, 15);
    const total = s.items.reduce((acc, it) => acc + it.qty * it.price, 0);
    const status = s.credit > 0 ? (s.cash + s.upi + s.card > 0 ? 'partial' : 'credit') : 'paid';
    insertSale.run(s.id, kiranaId, s.inv, s.custId, total, 0, 0, total, status, `seed-${s.id}`, 'Counter bill', demoUserId, ts);
    s.items.forEach((it, idx) => {
      insertSaleItem.run(`${s.id}-item-${idx}`, s.id, it.pid, it.name, it.qty, it.price, it.qty * it.price);
    });
    if (s.cash > 0) insertPayment.run(`${s.id}-pay-cash`, kiranaId, s.id, s.custId, null, 'cash', s.cash, '', ts);
    if (s.upi > 0) insertPayment.run(`${s.id}-pay-upi`, kiranaId, s.id, s.custId, null, 'upi', s.upi, `UPI-${s.inv}`, ts);
    if (s.card > 0) insertPayment.run(`${s.id}-pay-card`, kiranaId, s.id, s.custId, null, 'card', s.card, `CARD-${s.inv}`, ts);
    if (s.credit > 0) insertPayment.run(`${s.id}-pay-credit`, kiranaId, s.id, s.custId, null, 'credit', s.credit, '', ts);
    insertInvoice.run(`inv-${s.id}`, kiranaId, s.id, s.inv, s.custName, s.custPhone, total, 0, total, ts);
  }

  // Boutique & Restaurant initial sales
  insertSale.run('sale-b1', boutiqueId, 'BTQ-201', 'cust-b1', 3940, 0, 197, 4137, 'paid', 'seed-b1', 'Festive order', demoUserId, isoDaysAgo(0, 13, 0));
  insertSaleItem.run('sale-b1-i1', 'sale-b1', 'prod-b1', 'Blue Kurti', 1, 1490, 1490);
  insertSaleItem.run('sale-b1-i2', 'sale-b1', 'prod-b3', 'Chikankari Kurta Set', 1, 2450, 2450);
  insertPayment.run('pay-b1', boutiqueId, 'sale-b1', 'cust-b1', null, 'upi', 4137, 'UPI-BTQ201', isoDaysAgo(0, 13, 0));
  insertInvoice.run('inv-b1', boutiqueId, 'sale-b1', 'BTQ-201', 'Ananya Kapoor', '+91 98201 12345', 3940, 197, 4137, isoDaysAgo(0, 13, 0));

  insertSale.run('sale-r1', restaurantId, 'RST-501', 'cust-r1', 900, 0, 45, 945, 'paid', 'seed-r1', 'Table 2 Dine-in', demoUserId, isoDaysAgo(0, 14, 0));
  insertSaleItem.run('sale-r1-i1', 'sale-r1', 'prod-r1', 'Paneer Butter Masala', 2, 260, 520);
  insertSaleItem.run('sale-r1-i2', 'sale-r1', 'prod-r4', 'Butter Naan', 4, 55, 220);
  insertSaleItem.run('sale-r1-i3', 'sale-r1', 'prod-r6', 'Filter Coffee', 2, 80, 160);
  insertPayment.run('pay-r1', restaurantId, 'sale-r1', 'cust-r1', null, 'upi', 945, 'UPI-RST501', isoDaysAgo(0, 14, 0));
  insertInvoice.run('inv-r1', restaurantId, 'sale-r1', 'RST-501', 'Karan Mehra', '+91 98301 34567', 900, 45, 945, isoDaysAgo(0, 14, 0));

  // Credit Ledger Entries
  const insertCredit = db.prepare(`
    INSERT INTO credit_ledger (id, business_id, customer_id, entry_type, amount, balance_after, description, due_date, idempotency_key, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertCredit.run('cred-1', kiranaId, 'cust-k1', 'credit_given', 1250, 1250, 'Monthly groceries & oil on udhaar', dateDaysAgo(-5), 'seed-cred-1', isoDaysAgo(4, 16, 0));
  insertCredit.run('cred-2', kiranaId, 'cust-k2', 'credit_given', 950, 950, 'Atta & household provisions', dateDaysAgo(-3), 'seed-cred-2', isoDaysAgo(3, 11, 0));
  insertCredit.run('cred-3', kiranaId, 'cust-k2', 'payment_received', 300, 650, 'Partial cash payment', null, 'seed-cred-3', isoDaysAgo(1, 18, 0));
  insertCredit.run('cred-4', kiranaId, 'cust-k4', 'credit_given', 2150, 2150, 'Bulk pulses & rice credit (Overdue)', dateDaysAgo(2), 'seed-cred-4', isoDaysAgo(9, 12, 0));
  insertCredit.run('cred-5', kiranaId, 'cust-k5', 'credit_given', 420, 420, 'Tea & sugar pack', dateDaysAgo(-7), 'seed-cred-5', isoDaysAgo(2, 10, 0));
  insertCredit.run('cred-6', kiranaId, 'cust-k7', 'credit_given', 380, 380, 'Dairy & biscuits', dateDaysAgo(-4), 'seed-cred-6', isoDaysAgo(3, 19, 0));
  insertCredit.run('cred-7', kiranaId, 'cust-k9', 'credit_given', 950, 950, 'Festive dry rations', dateDaysAgo(-6), 'seed-cred-7', isoDaysAgo(1, 15, 0));
  insertCredit.run('cred-8', kiranaId, 'cust-k10', 'credit_given', 1600, 1600, 'Weekly family ration (Overdue)', dateDaysAgo(3), 'seed-cred-8', isoDaysAgo(10, 13, 0));
  insertCredit.run('cred-b1', boutiqueId, 'cust-b1', 'credit_given', 1500, 1500, 'Balance on custom embroidery blouse', dateDaysAgo(-4), 'seed-cred-b1', isoDaysAgo(2, 16, 0));

  // Expenses
  const insertExpense = db.prepare(`
    INSERT INTO expenses (id, business_id, category, description, amount, payment_method, supplier_id, expense_date, idempotency_key, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertExpense.run('exp-1', kiranaId, 'Inventory Restock', 'Morning milk & dairy crate delivery', 1450, 'upi', 'sup-k1', dateDaysAgo(0), 'seed-exp-1', isoDaysAgo(0, 7, 30));
  insertExpense.run('exp-2', kiranaId, 'Utilities', 'Shop electricity bill', 1850, 'upi', null, dateDaysAgo(1), 'seed-exp-2', isoDaysAgo(1, 10, 0));
  insertExpense.run('exp-3', kiranaId, 'Transport', 'Auto freight from Khari Baoli', 420, 'cash', 'sup-k2', dateDaysAgo(2), 'seed-exp-3', isoDaysAgo(2, 9, 0));
  insertExpense.run('exp-4', kiranaId, 'Staff Salary', 'Helper weekly advance', 1500, 'cash', null, dateDaysAgo(4), 'seed-exp-4', isoDaysAgo(4, 19, 0));
  insertExpense.run('exp-b1', boutiqueId, 'Tailoring & Embroidery', 'Master artisan stitching payout', 1800, 'upi', 'sup-b1', dateDaysAgo(0), 'seed-exp-b1', isoDaysAgo(0, 11, 0));
  insertExpense.run('exp-r1', restaurantId, 'Fresh Produce', 'Morning vegetables & paneer supply', 1250, 'cash', 'sup-r1', dateDaysAgo(0), 'seed-exp-r1', isoDaysAgo(0, 8, 0));

  // Purchase Order Draft
  db.prepare(`
    INSERT INTO purchase_orders (id, business_id, supplier_id, items_json, total_amount, status, whatsapp_draft, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'po-k1',
    kiranaId,
    'sup-k1',
    JSON.stringify([{ productId: 'prod-k1', name: 'Amul Milk 500ml', quantity: 40, unitCost: 28 }]),
    1120,
    'draft',
    'Namaste Mahajan Dairy & Cold Chain ji, Sharma Kirana & General Store se urgent order: 40 packet Amul Milk 500ml aaj evening slot mein bhej dijiye. Estimated total ₹1,120. Dhanyavaad!',
    isoDaysAgo(0, 8, 45),
  );

  // Restaurant Tables & Orders
  const insertTable = db.prepare(`
    INSERT INTO restaurant_tables (id, business_id, table_number, seats, status)
    VALUES (?, ?, ?, ?, ?)
  `);
  for (let t = 1; t <= 8; t++) {
    const status = t === 1 || t === 4 ? 'occupied' : t === 6 ? 'reserved' : 'available';
    insertTable.run(`tbl-${t}`, restaurantId, t, t % 2 === 0 ? 4 : 2, status);
  }

  const insertRestOrder = db.prepare(`
    INSERT INTO restaurant_orders (id, business_id, table_id, table_number, items_json, total_amount, kitchen_status, payment_status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertRestOrder.run(
    'ro-1',
    restaurantId,
    'tbl-1',
    1,
    JSON.stringify([
      { productId: 'prod-r2', name: 'Masala Dosa', quantity: 2, price: 140 },
      { productId: 'prod-r6', name: 'Filter Coffee', quantity: 2, price: 70 },
    ]),
    420,
    'preparing',
    'unpaid',
    isoDaysAgo(0, 12, 30),
  );
  insertRestOrder.run(
    'ro-4',
    restaurantId,
    'tbl-4',
    4,
    JSON.stringify([
      { productId: 'prod-r1', name: 'Paneer Butter Masala', quantity: 1, price: 260 },
      { productId: 'prod-r4', name: 'Butter Naan', quantity: 3, price: 55 },
      { productId: 'prod-r3', name: 'Veg Dum Biryani', quantity: 1, price: 220 },
    ]),
    645,
    'pending',
    'unpaid',
    isoDaysAgo(0, 13, 15),
  );

  // Boutique Variants & Alterations
  const insertVariant = db.prepare(`
    INSERT INTO boutique_variants (id, business_id, product_id, garment_name, size, color, fabric, price, stock_qty, customer_name, measurements_json, alteration_status, order_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertVariant.run('bv-1', boutiqueId, 'prod-b1', 'Blue Kurti', 'M', 'Royal Blue', 'Mulmul Cotton', 1490, 5, '', JSON.stringify({ chest: '38"', waist: '32"', length: '44"' }), 'none', 'catalogue');
  insertVariant.run('bv-2', boutiqueId, 'prod-b1', 'Blue Kurti', 'L', 'Royal Blue', 'Mulmul Cotton', 1490, 4, '', JSON.stringify({ chest: '40"', waist: '34"', length: '44"' }), 'none', 'catalogue');
  insertVariant.run('bv-3', boutiqueId, 'prod-b3', 'Chikankari Kurta Set', 'M', 'Ivory White', 'Georgette', 2450, 3, 'Ananya Kapoor', JSON.stringify({ chest: '37"', waist: '31"', shoulder: '14.5"', notes: 'Hem sleeve by 0.5 inch' }), 'in_progress', 'ordered');
  insertVariant.run('bv-4', boutiqueId, 'prod-b2', 'Banarasi Silk Saree', 'Free', 'Crimson Gold', 'Katan Silk', 5990, 4, 'Ritu Malhotra', JSON.stringify({ notes: 'Fall & pico + blouse stitching 36" chest' }), 'pending', 'ordered');

  // Notifications
  const insertNotif = db.prepare(`
    INSERT INTO notifications (id, business_id, severity, title, message, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `);
  insertNotif.run('notif-1', kiranaId, 'critical', 'Low Stock Alert: Amul Milk 500ml', 'Only 7 packets left (minimum threshold: 20). Stock Agent recommends ordering 40 packets.', isoDaysAgo(0, 8, 30));
  insertNotif.run('notif-2', kiranaId, 'warning', 'Overdue Udhaar: Vikram Patel', '₹2,150 outstanding past due date. Customer Relationship Agent drafted a polite WhatsApp reminder.', isoDaysAgo(0, 9, 15));
  insertNotif.run('notif-3', kiranaId, 'warning', 'Low Stock: Fortune Mustard Oil 1L', '4 bottles remaining vs 12 minimum.', isoDaysAgo(0, 10, 0));

  // Initial Agent Activities
  const insertAct = db.prepare(`
    INSERT INTO agent_activities (id, business_id, workflow_id, agent_id, agent_name, action, input_summary, output_summary, status, duration_ms, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertAct.run('act-1', kiranaId, 'wf-seed-1', 'stock', 'Stock Intelligence Agent', 'Morning Stock Scan', 'Evaluated 18 active SKUs against 14-day sales velocity', 'Flagged 4 low-stock items (Amul Milk, Fortune Oil, Basmati Rice, Surf Excel)', 'completed', 42, isoDaysAgo(0, 8, 30));
  insertAct.run('act-2', kiranaId, 'wf-seed-2', 'udhar', 'Udhar Credit Agent', 'Overdue Account Audit', 'Scanned 10 customer credit ledgers', 'Identified 2 overdue accounts totaling ₹3,750 (Vikram Patel, Suresh Yadav)', 'completed', 35, isoDaysAgo(0, 9, 15));
  insertAct.run('act-3', kiranaId, 'wf-seed-3', 'strategy', 'Business Strategy Agent', 'Daily Briefing Ready', 'Aggregated sales, cash/UPI split, and procurement priorities', 'Today net revenue ₹2,596 across 3 invoices; reorder budget within ₹18,000 cap', 'completed', 58, isoDaysAgo(0, 10, 30));

  seedDemoFeedback(db);

  // Initial Audit Log
  db.prepare(`
    INSERT INTO audit_logs (id, business_id, user_id, user_name, action, entity_type, entity_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('aud-1', kiranaId, demoUserId, 'Arjun Sharma', 'DEMO_WORKSPACE_INITIALIZED', 'business', kiranaId, 'Initialized Sharma Kirana & General Store demo ledger', now);
}

function seedDemoFeedback(db: DatabaseSync): void {
  const kiranaId = 'biz-kirana-demo';
  const boutiqueId = 'biz-boutique-demo';
  const restaurantId = 'biz-restaurant-demo';

  const insertFb = db.prepare(`
    INSERT OR IGNORE INTO customer_feedback (id, business_id, customer_id, customer_name, rating, sentiment, category, comment, status, source, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertFb.run('fb-1', kiranaId, 'cust-k2', 'Sita Devi', 5, 'positive', 'service', 'Subah 7 baje fresh Amul milk aur atta time par mil jata hai, billing bhi fast hai.', 'resolved', 'voice', isoDaysAgo(0, 10, 20));
  insertFb.run('fb-2', kiranaId, 'cust-k3', 'Priya Sharma', 5, 'positive', 'quality', 'India Gate Basmati rice aur Toor Dal ki quality bahut acchi hai, UPI QR se instant pay ho gaya.', 'resolved', 'manual', isoDaysAgo(1, 14, 10));
  insertFb.run('fb-3', kiranaId, 'cust-k1', 'Ramesh Kumar', 4, 'positive', 'pricing', 'Wholesale rate par mustard oil milta hai, bas evening rush mein ek extra counter chahiye.', 'open', 'voice', isoDaysAgo(2, 18, 45));
  insertFb.run('fb-4', kiranaId, 'cust-k4', 'Vikram Patel', 2, 'negative', 'delivery', 'Yesterday home delivery packet thoda late aaya aur oil bottle cap loose tha.', 'open', 'manual', isoDaysAgo(3, 16, 15));
  insertFb.run('fb-5', boutiqueId, 'cust-b1', 'Ananya Kapoor', 5, 'positive', 'quality', 'Chikankari Kurta fitting and embroidery finish looked gorgeous for the festive event.', 'resolved', 'voice', isoDaysAgo(1, 15, 0));
  insertFb.run('fb-6', restaurantId, 'cust-r1', 'Karan Mehra', 4, 'positive', 'quality', 'Paneer Butter Masala aur Filter Coffee authentic taste tha, Table 2 service quick rahi.', 'resolved', 'manual', isoDaysAgo(0, 14, 30));
}
