import { parseVoiceCommandDeterministic } from '../../server/agents/intentEngine';
import { AGENT_PROFILES } from '../utils/agentCatalog';
import { computeReorderRecommendations, computeInventoryValue } from '../utils/businessRules';
import { buildUpiPayUri, deriveFeedbackSentiment, extractUpiIdFromText, isValidUpiId, parseUpiUri } from '../utils/upiUtils';
import { parseSingleVoiceField, parseVoiceRegistration } from '../utils/voiceRegistrationParser';
import type {
  AgentActivity,
  AgentDefinition,
  AuditLog,
  BoutiqueVariant,
  Business,
  CreditEntry,
  Customer,
  CustomerFeedback,
  DashboardSummary,
  Expense,
  LanguageCode,
  NotificationItem,
  OrchestratorResponse,
  Product,
  PurchaseOrder,
  RestaurantOrder,
  RestaurantTable,
  Sale,
  SaleItem,
  Supplier,
  User,
} from '../types/index';

const STORAGE_KEY = 'vyaparvani_static_db_v1';
const SESSION_KEY = 'vyaparvani_static_session_v1';

interface StaticDbState {
  users: (User & { password: string })[];
  businesses: Business[];
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  creditEntries: CreditEntry[];
  expenses: Expense[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  restaurantTables: RestaurantTable[];
  restaurantOrders: RestaurantOrder[];
  boutiqueVariants: BoutiqueVariant[];
  feedback: CustomerFeedback[];
  agentActivities: AgentActivity[];
  auditLogs: AuditLog[];
  notifications: NotificationItem[];
  invoiceSeq: number;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function isoDaysAgo(daysAgo: number, hour = 11, minute = 0): string {
  const now = Date.now();
  const d = new Date(now);
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  if (daysAgo === 0 && d.getTime() > now - 60_000) {
    return new Date(now - Math.max(2, (24 - hour) * 5 + (60 - minute)) * 60_000).toISOString();
  }
  return d.toISOString();
}

function buildInitialStaticState(): StaticDbState {
  const demoUser: User & { password: string } = {
    id: 'demo-user-1',
    name: 'Arjun Sharma',
    email: 'arjun@vyaparvani.in',
    phone: '+91 98110 45210',
    role: 'owner',
    isDemo: true,
    password: 'Demo@1234',
  };

  const kiranaId = 'biz-kirana-demo';
  const boutiqueId = 'biz-boutique-demo';
  const restaurantId = 'biz-restaurant-demo';

  const businesses: Business[] = [
    {
      id: kiranaId,
      ownerId: demoUser.id,
      name: 'Sharma Kirana & General Store',
      type: 'kirana',
      gstin: '07AABCS1429B1Z5',
      phone: '+91 98110 45210',
      address: 'Shop 14, Lajpat Nagar Market, New Delhi',
      language: 'hinglish',
      currency: 'INR',
      isDemo: true,
      upiId: 'sharmakirna@okaxis',
      dailyPurchaseBudget: 18000,
      taxRate: 0,
      createdAt: isoDaysAgo(30),
    },
    {
      id: boutiqueId,
      ownerId: demoUser.id,
      name: 'KalaKriti Ethnic Boutique',
      type: 'boutique',
      gstin: '07AABCK9912L1Z2',
      phone: '+91 98110 45211',
      address: 'B-22, Hauz Khas Enclave, New Delhi',
      language: 'hinglish',
      currency: 'INR',
      isDemo: true,
      upiId: 'kalakriti@okicici',
      dailyPurchaseBudget: 35000,
      taxRate: 5,
      createdAt: isoDaysAgo(30),
    },
    {
      id: restaurantId,
      ownerId: demoUser.id,
      name: 'Annapurna Spice Kitchen',
      type: 'restaurant',
      gstin: '07AABCA7731R1Z9',
      phone: '+91 98110 45212',
      address: 'SCO 8, Sector 18, Noida',
      language: 'hinglish',
      currency: 'INR',
      isDemo: true,
      upiId: 'annapurna@okhdfcbank',
      dailyPurchaseBudget: 20000,
      taxRate: 5,
      createdAt: isoDaysAgo(30),
    },
  ];

  const products: Product[] = [
    { id: 'prod-k1', businessId: kiranaId, sku: 'KIR-001', name: 'Amul Milk 500ml', category: 'Dairy', unit: 'packet', costPrice: 28, sellingPrice: 33, taxRate: 0, stockQty: 7, minStockLevel: 20, isActive: true, updatedAt: isoDaysAgo(1) },
    { id: 'prod-k2', businessId: kiranaId, sku: 'KIR-002', name: 'Tata Salt 1kg', category: 'Staples', unit: 'packet', costPrice: 22, sellingPrice: 28, taxRate: 0, stockQty: 64, minStockLevel: 15, isActive: true, updatedAt: isoDaysAgo(1) },
    { id: 'prod-k3', businessId: kiranaId, sku: 'KIR-003', name: 'Aashirvaad Atta 10kg', category: 'Flour & Grains', unit: 'bag', costPrice: 395, sellingPrice: 445, taxRate: 0, stockQty: 18, minStockLevel: 8, isActive: true, updatedAt: isoDaysAgo(1) },
    { id: 'prod-k4', businessId: kiranaId, sku: 'KIR-004', name: 'Fortune Mustard Oil 1L', category: 'Edible Oil', unit: 'bottle', costPrice: 142, sellingPrice: 168, taxRate: 5, stockQty: 4, minStockLevel: 12, isActive: true, updatedAt: isoDaysAgo(1) },
    { id: 'prod-k5', businessId: kiranaId, sku: 'KIR-005', name: 'India Gate Basmati Rice 5kg', category: 'Flour & Grains', unit: 'bag', costPrice: 480, sellingPrice: 560, taxRate: 0, stockQty: 5, minStockLevel: 10, isActive: true, updatedAt: isoDaysAgo(1) },
    { id: 'prod-k6', businessId: kiranaId, sku: 'KIR-006', name: 'Toor Dal Premium 1kg', category: 'Pulses', unit: 'packet', costPrice: 138, sellingPrice: 165, taxRate: 0, stockQty: 26, minStockLevel: 10, isActive: true, updatedAt: isoDaysAgo(1) },
    { id: 'prod-k7', businessId: kiranaId, sku: 'KIR-007', name: 'Parle-G Gold Biscuits', category: 'Snacks', unit: 'packet', costPrice: 8, sellingPrice: 10, taxRate: 5, stockQty: 95, minStockLevel: 25, isActive: true, updatedAt: isoDaysAgo(1) },
    { id: 'prod-k8', businessId: kiranaId, sku: 'KIR-008', name: 'Maggi Masala Noodles Pack', category: 'Instant Food', unit: 'packet', costPrice: 11, sellingPrice: 14, taxRate: 12, stockQty: 82, minStockLevel: 25, isActive: true, updatedAt: isoDaysAgo(1) },
    { id: 'prod-b1', businessId: boutiqueId, sku: 'BTQ-001', name: 'Chanderi Silk Kurta Set', category: 'Ethnic Wear', unit: 'piece', costPrice: 1650, sellingPrice: 2890, taxRate: 5, stockQty: 8, minStockLevel: 4, isActive: true, updatedAt: isoDaysAgo(1) },
    { id: 'prod-b2', businessId: boutiqueId, sku: 'BTQ-002', name: 'Banarasi Organza Dupatta', category: 'Dupattas', unit: 'piece', costPrice: 920, sellingPrice: 1650, taxRate: 5, stockQty: 3, minStockLevel: 6, isActive: true, updatedAt: isoDaysAgo(1) },
    { id: 'prod-r1', businessId: restaurantId, sku: 'RES-001', name: 'Paneer Butter Masala', category: 'Main Course', unit: 'plate', costPrice: 110, sellingPrice: 280, taxRate: 5, stockQty: 45, minStockLevel: 10, isActive: true, updatedAt: isoDaysAgo(1) },
    { id: 'prod-r2', businessId: restaurantId, sku: 'RES-002', name: 'Dal Makhani', category: 'Main Course', unit: 'plate', costPrice: 85, sellingPrice: 240, taxRate: 5, stockQty: 50, minStockLevel: 10, isActive: true, updatedAt: isoDaysAgo(1) },
    { id: 'prod-r3', businessId: restaurantId, sku: 'RES-003', name: 'Butter Naan', category: 'Breads', unit: 'piece', costPrice: 15, sellingPrice: 55, taxRate: 5, stockQty: 120, minStockLevel: 20, isActive: true, updatedAt: isoDaysAgo(1) },
  ];

  const customers: Customer[] = [
    { id: 'cust-k1', businessId: kiranaId, name: 'Ramesh Kumar', phone: '+91 98101 22334', email: 'ramesh@gmail.com', segment: 'regular', creditLimit: 5000, totalSpent: 14800, outstandingBalance: 1250, lastPurchaseAt: isoDaysAgo(0, 10, 15), createdAt: isoDaysAgo(25) },
    { id: 'cust-k2', businessId: kiranaId, name: 'Sita Devi', phone: '+91 98102 33445', email: 'sita.devi@gmail.com', segment: 'vip', creditLimit: 6000, totalSpent: 22400, outstandingBalance: 850, lastPurchaseAt: isoDaysAgo(1, 16, 20), createdAt: isoDaysAgo(25) },
    { id: 'cust-k3', businessId: kiranaId, name: 'Vikram Patel', phone: '+91 98103 44556', email: 'vikram.p@gmail.com', segment: 'at_risk', creditLimit: 4000, totalSpent: 9800, outstandingBalance: 2400, lastPurchaseAt: isoDaysAgo(4, 14, 10), createdAt: isoDaysAgo(25) },
    { id: 'cust-k4', businessId: kiranaId, name: 'Priya Sharma', phone: '+91 98104 55667', email: 'priya.sharma@gmail.com', segment: 'vip', creditLimit: 8000, totalSpent: 31200, outstandingBalance: 0, lastPurchaseAt: isoDaysAgo(0, 11, 30), createdAt: isoDaysAgo(25) },
    { id: 'cust-b1', businessId: boutiqueId, name: 'Ananya Verma', phone: '+91 98711 10021', email: 'ananya@gmail.com', segment: 'vip', creditLimit: 15000, totalSpent: 28400, outstandingBalance: 2200, lastPurchaseAt: isoDaysAgo(1), createdAt: isoDaysAgo(20) },
    { id: 'cust-r1', businessId: restaurantId, name: 'Karan Malhotra', phone: '+91 98222 11002', email: 'karan@gmail.com', segment: 'vip', creditLimit: 5000, totalSpent: 12600, outstandingBalance: 0, lastPurchaseAt: isoDaysAgo(0, 13, 0), createdAt: isoDaysAgo(18) },
  ];

  const sales: Sale[] = [
    {
      id: 'sale-k1',
      businessId: kiranaId,
      invoiceNo: 'VV-1041',
      customerId: 'cust-k1',
      customerName: 'Ramesh Kumar',
      subtotal: 450,
      discount: 0,
      taxAmount: 0,
      totalAmount: 450,
      paymentStatus: 'paid',
      payments: { cash: 0, upi: 450, card: 0, credit: 0 },
      items: [{ productId: 'prod-k3', productName: 'Aashirvaad Atta 10kg', quantity: 1, unitPrice: 445, lineTotal: 445 }],
      notes: 'Morning Counter Bill',
      createdAt: isoDaysAgo(0, 9, 45),
    },
    {
      id: 'sale-k2',
      businessId: kiranaId,
      invoiceNo: 'VV-1040',
      customerId: 'cust-k4',
      customerName: 'Priya Sharma',
      subtotal: 890,
      discount: 0,
      taxAmount: 0,
      totalAmount: 890,
      paymentStatus: 'paid',
      payments: { cash: 390, upi: 500, card: 0, credit: 0 },
      items: [{ productId: 'prod-k5', productName: 'India Gate Basmati Rice 5kg', quantity: 1, unitPrice: 560, lineTotal: 560 }, { productId: 'prod-k6', productName: 'Toor Dal Premium 1kg', quantity: 2, unitPrice: 165, lineTotal: 330 }],
      notes: 'UPI + Cash Split',
      createdAt: isoDaysAgo(0, 11, 20),
    },
    {
      id: 'sale-k3',
      businessId: kiranaId,
      invoiceNo: 'VV-1039',
      customerId: 'cust-k2',
      customerName: 'Sita Devi',
      subtotal: 684,
      discount: 0,
      taxAmount: 0,
      totalAmount: 684,
      paymentStatus: 'paid',
      payments: { cash: 684, upi: 0, card: 0, credit: 0 },
      items: [{ productId: 'prod-k4', productName: 'Fortune Mustard Oil 1L', quantity: 4, unitPrice: 168, lineTotal: 672 }],
      notes: 'Cash billing',
      createdAt: isoDaysAgo(1, 16, 15),
    },
    {
      id: 'sale-k4',
      businessId: kiranaId,
      invoiceNo: 'VV-1038',
      customerId: 'cust-k3',
      customerName: 'Vikram Patel',
      subtotal: 1340,
      discount: 0,
      taxAmount: 0,
      totalAmount: 1340,
      paymentStatus: 'partial',
      payments: { cash: 340, upi: 0, card: 0, credit: 1000 },
      items: [{ productId: 'prod-k5', productName: 'India Gate Basmati Rice 5kg', quantity: 2, unitPrice: 560, lineTotal: 1120 }],
      notes: 'Partial udhaar',
      createdAt: isoDaysAgo(3, 14, 10),
    },
    {
      id: 'sale-b1',
      businessId: boutiqueId,
      invoiceNo: 'VV-2001',
      customerId: 'cust-b1',
      customerName: 'Ananya Verma',
      subtotal: 2890,
      discount: 0,
      taxAmount: 145,
      totalAmount: 3035,
      paymentStatus: 'paid',
      payments: { cash: 0, upi: 3035, card: 0, credit: 0 },
      items: [{ productId: 'prod-b1', productName: 'Chanderi Silk Kurta Set', quantity: 1, unitPrice: 2890, lineTotal: 2890 }],
      notes: 'Festive collection',
      createdAt: isoDaysAgo(0, 12, 10),
    },
    {
      id: 'sale-r1',
      businessId: restaurantId,
      invoiceNo: 'VV-3001',
      customerId: 'cust-r1',
      customerName: 'Karan Malhotra',
      subtotal: 685,
      discount: 0,
      taxAmount: 34,
      totalAmount: 719,
      paymentStatus: 'paid',
      payments: { cash: 0, upi: 719, card: 0, credit: 0 },
      items: [{ productId: 'prod-r1', productName: 'Paneer Butter Masala', quantity: 2, unitPrice: 280, lineTotal: 560 }],
      notes: 'Table 2 Dine-in',
      createdAt: isoDaysAgo(0, 13, 25),
    },
  ];

  const creditEntries: CreditEntry[] = [
    { id: 'cred-1', businessId: kiranaId, customerId: 'cust-k1', customerName: 'Ramesh Kumar', customerPhone: '+91 98101 22334', entryType: 'credit_given', amount: 1250, balanceAfter: 1250, description: 'Monthly ration items on credit', dueDate: isoDaysAgo(-7).slice(0, 10), createdAt: isoDaysAgo(5) },
    { id: 'cred-2', businessId: kiranaId, customerId: 'cust-k2', customerName: 'Sita Devi', customerPhone: '+91 98102 33445', entryType: 'credit_given', amount: 850, balanceAfter: 850, description: 'Groceries & dairy khata', dueDate: isoDaysAgo(-4).slice(0, 10), createdAt: isoDaysAgo(4) },
    { id: 'cred-3', businessId: kiranaId, customerId: 'cust-k3', customerName: 'Vikram Patel', customerPhone: '+91 98103 44556', entryType: 'credit_given', amount: 2400, balanceAfter: 2400, description: 'Bulk rice & oil credit', dueDate: isoDaysAgo(1).slice(0, 10), createdAt: isoDaysAgo(9) },
    { id: 'cred-b1', businessId: boutiqueId, customerId: 'cust-b1', customerName: 'Ananya Verma', customerPhone: '+91 98711 10021', entryType: 'credit_given', amount: 2200, balanceAfter: 2200, description: 'Bridal embroidery advance balance', dueDate: isoDaysAgo(-5).slice(0, 10), createdAt: isoDaysAgo(3) },
  ];

  const expenses: Expense[] = [
    { id: 'exp-1', businessId: kiranaId, category: 'Electricity & Utilities', description: 'Shop Electricity Bill', amount: 1850, paymentMethod: 'upi', supplierId: null, expenseDate: isoDaysAgo(2).slice(0, 10), createdAt: isoDaysAgo(2) },
    { id: 'exp-2', businessId: kiranaId, category: 'Inventory Restock', description: 'Amul Dairy Morning Crate', amount: 2400, paymentMethod: 'cash', supplierId: 'sup-k1', supplierName: 'Mother & Amul Distributor', expenseDate: isoDaysAgo(0).slice(0, 10), createdAt: isoDaysAgo(0, 7, 30) },
    { id: 'exp-3', businessId: kiranaId, category: 'Transport & Delivery', description: 'Auto delivery charges', amount: 320, paymentMethod: 'cash', supplierId: null, expenseDate: isoDaysAgo(1).slice(0, 10), createdAt: isoDaysAgo(1) },
  ];

  const suppliers: Supplier[] = [
    { id: 'sup-k1', businessId: kiranaId, name: 'Mother & Amul Distributor', phone: '+91 98119 77001', category: 'Dairy & Fresh', address: 'Okhla Phase II, New Delhi', outstandingPayable: 4200, createdAt: isoDaysAgo(30) },
    { id: 'sup-k2', businessId: kiranaId, name: 'Gupta Wholesale Traders', phone: '+91 98119 77002', category: 'Grains, Oil & Pulses', address: 'Naya Bazar, Old Delhi', outstandingPayable: 8500, createdAt: isoDaysAgo(30) },
    { id: 'sup-b1', businessId: boutiqueId, name: 'Jaipur Handloom Emporium', phone: '+91 98290 11223', category: 'Fabrics & Dupattas', address: 'Johari Bazar, Jaipur', outstandingPayable: 12000, createdAt: isoDaysAgo(20) },
  ];

  const purchaseOrders: PurchaseOrder[] = [
    {
      id: 'po-1',
      businessId: kiranaId,
      supplierId: 'sup-k2',
      supplierName: 'Gupta Wholesale Traders',
      supplierPhone: '+91 98119 77002',
      items: [{ productId: 'prod-k4', name: 'Fortune Mustard Oil 1L', quantity: 24, unitCost: 142 }],
      totalAmount: 3408,
      status: 'sent',
      whatsappDraft: 'Namaste Gupta Wholesale Traders ji, Sharma Kirana ke liye 24 Fortune Mustard Oil 1L bhej dijiye.',
      createdAt: isoDaysAgo(2),
    },
  ];

  const restaurantTables: RestaurantTable[] = [
    { id: 'tbl-1', businessId: restaurantId, tableNumber: 1, seats: 4, status: 'available' },
    { id: 'tbl-2', businessId: restaurantId, tableNumber: 2, seats: 4, status: 'occupied' },
    { id: 'tbl-3', businessId: restaurantId, tableNumber: 3, seats: 2, status: 'available' },
    { id: 'tbl-4', businessId: restaurantId, tableNumber: 4, seats: 6, status: 'reserved' },
  ];

  const restaurantOrders: RestaurantOrder[] = [
    {
      id: 'rord-1',
      businessId: restaurantId,
      tableId: 'tbl-2',
      tableNumber: 2,
      items: [{ productId: 'prod-r1', name: 'Paneer Butter Masala', quantity: 2, price: 280 }, { productId: 'prod-r3', name: 'Butter Naan', quantity: 4, price: 55 }],
      totalAmount: 780,
      kitchenStatus: 'preparing',
      paymentStatus: 'unpaid',
      createdAt: isoDaysAgo(0, 12, 40),
    },
  ];

  const boutiqueVariants: BoutiqueVariant[] = [
    {
      id: 'bv-1',
      businessId: boutiqueId,
      productId: 'prod-b1',
      garmentName: 'Chanderi Silk Kurta Set',
      size: 'M',
      color: 'Royal Ivory',
      fabric: 'Chanderi Silk',
      price: 2890,
      stockQty: 5,
      customerName: 'Ananya Verma',
      measurements: { chest: '36', waist: '30', length: '44', shoulder: '14.5', notes: 'Add tassel tie on back' },
      alterationStatus: 'in_progress',
      orderStatus: 'ordered',
    },
  ];

  const feedback: CustomerFeedback[] = [
    { id: 'fb-1', businessId: kiranaId, customerId: 'cust-k2', customerName: 'Sita Devi', rating: 5, sentiment: 'positive', category: 'service', comment: 'Subah 7 baje fresh Amul milk aur atta time par mil jata hai, billing bhi fast hai.', status: 'resolved', source: 'voice', createdAt: isoDaysAgo(0, 9, 45) },
    { id: 'fb-2', businessId: kiranaId, customerId: 'cust-k4', customerName: 'Priya Sharma', rating: 5, sentiment: 'positive', category: 'quality', comment: 'India Gate Basmati rice aur Toor Dal ki quality bahut acchi hai, UPI QR se instant pay ho gaya.', status: 'resolved', source: 'manual', createdAt: isoDaysAgo(1, 14, 10) },
    { id: 'fb-3', businessId: kiranaId, customerId: 'cust-k1', customerName: 'Ramesh Kumar', rating: 4, sentiment: 'positive', category: 'pricing', comment: 'Wholesale rate par mustard oil milta hai, bas evening rush mein ek extra counter chahiye.', status: 'open', source: 'voice', createdAt: isoDaysAgo(2, 18, 45) },
    { id: 'fb-4', businessId: kiranaId, customerId: 'cust-k3', customerName: 'Vikram Patel', rating: 2, sentiment: 'negative', category: 'delivery', comment: 'Last home delivery 45 minute late aayi aur 1 packet biscuit missing tha.', status: 'open', source: 'manual', createdAt: isoDaysAgo(3, 16, 20) },
    { id: 'fb-5', businessId: boutiqueId, customerId: 'cust-b1', customerName: 'Ananya Verma', rating: 5, sentiment: 'positive', category: 'quality', comment: 'Chanderi Silk Kurta fitting ekdum perfect thi aur zari work bahut neat hai.', status: 'resolved', source: 'voice', createdAt: isoDaysAgo(1, 13, 15) },
    { id: 'fb-6', businessId: restaurantId, customerId: 'cust-r1', customerName: 'Karan Malhotra', rating: 4, sentiment: 'positive', category: 'service', comment: 'Dal Makhani aur Butter Naan garam aur delicious the, QR payment smooth raha.', status: 'resolved', source: 'manual', createdAt: isoDaysAgo(1, 20, 30) },
  ];

  const notifications: NotificationItem[] = [
    { id: 'notif-1', businessId: kiranaId, severity: 'critical', title: 'Low Stock: Fortune Mustard Oil 1L', message: 'Only 4 bottles left (minimum 12). Draft supplier PO.', isRead: false, createdAt: isoDaysAgo(0, 8, 30) },
    { id: 'notif-2', businessId: kiranaId, severity: 'warning', title: 'Overdue Udhaar: Vikram Patel', message: '₹2,400 pending past due date. Send WhatsApp reminder.', isRead: false, createdAt: isoDaysAgo(0, 9, 0) },
    { id: 'notif-3', businessId: kiranaId, severity: 'info', title: 'New Customer Feedback', message: 'Vikram Patel raised a 2-star delivery follow-up.', isRead: false, createdAt: isoDaysAgo(0, 9, 30) },
  ];

  const auditLogs: AuditLog[] = [
    { id: 'aud-1', businessId: kiranaId, userId: demoUser.id, userName: demoUser.name, action: 'DEMO_INITIALIZED', entityType: 'business', entityId: kiranaId, details: 'Demo workspace loaded in GitHub Pages standalone mode', createdAt: isoDaysAgo(0, 8, 0) },
  ];

  return {
    users: [demoUser],
    businesses,
    products,
    customers,
    sales,
    creditEntries,
    expenses,
    suppliers,
    purchaseOrders,
    restaurantTables,
    restaurantOrders,
    boutiqueVariants,
    feedback,
    agentActivities: [],
    auditLogs,
    notifications,
    invoiceSeq: 1042,
  };
}

function loadState(): StaticDbState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StaticDbState;
      if (parsed && Array.isArray(parsed.businesses) && parsed.businesses.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupted local storage
  }
  const initial = buildInitialStaticState();
  saveState(initial);
  return initial;
}

function saveState(state: StaticDbState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

function getCurrentUser(state: StaticDbState): User | null {
  try {
    const userId = localStorage.getItem(SESSION_KEY);
    if (!userId) return null;
    const u = state.users.find((x) => x.id === userId);
    if (!u) return null;
    return { id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, isDemo: u.isDemo };
  } catch {
    return null;
  }
}

function setCurrentUser(userId: string | null): void {
  try {
    if (userId) localStorage.setItem(SESSION_KEY, userId);
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

function logActivity(
  state: StaticDbState,
  businessId: string,
  workflowId: string,
  agentId: AgentActivity['agentId'],
  agentName: string,
  action: string,
  inputSummary: string,
  outputSummary: string,
  status: AgentActivity['status'] = 'completed',
): void {
  state.agentActivities.unshift({
    id: uid('act'),
    businessId,
    workflowId,
    agentId,
    agentName,
    action,
    inputSummary,
    outputSummary,
    status,
    durationMs: 14,
    createdAt: new Date().toISOString(),
  });
  state.agentActivities = state.agentActivities.slice(0, 80);
}

export const staticBrowserApi = {
  getSession: async () => {
    const state = loadState();
    const user = getCurrentUser(state);
    return { authenticated: Boolean(user), user };
  },

  getMe: async () => {
    const state = loadState();
    const user = getCurrentUser(state);
    if (!user) throw new Error('Not signed in');
    return { user };
  },

  login: async (email: string, password: string) => {
    const state = loadState();
    const found = state.users.find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password,
    );
    if (!found) throw new Error('Invalid email or password.');
    setCurrentUser(found.id);
    const user: User = { id: found.id, name: found.name, email: found.email, phone: found.phone, role: found.role, isDemo: found.isDemo };
    return { token: `static-${found.id}`, user };
  },

  register: async (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    role?: 'owner' | 'manager' | 'staff';
    businessName?: string;
    businessType?: string;
    language?: LanguageCode;
  }) => {
    const state = loadState();
    const email = payload.email.trim().toLowerCase();
    if (state.users.some((u) => u.email.toLowerCase() === email)) {
      throw new Error('An account with this email already exists.');
    }
    const newUser: User & { password: string } = {
      id: uid('usr'),
      name: payload.name.trim(),
      email,
      phone: payload.phone || '+91 98000 00000',
      role: payload.role || 'owner',
      isDemo: false,
      password: payload.password,
    };
    state.users.push(newUser);
    let defaultBusinessId: string | null = null;
    if (payload.businessName?.trim()) {
      const slug = payload.businessName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'vyapar';
      const biz: Business = {
        id: uid('biz'),
        ownerId: newUser.id,
        name: payload.businessName.trim(),
        type: (payload.businessType as Business['type']) || 'kirana',
        gstin: '',
        phone: newUser.phone,
        address: 'India',
        language: payload.language || 'hinglish',
        currency: 'INR',
        isDemo: false,
        upiId: `${slug}@okaxis`,
        dailyPurchaseBudget: 15000,
        taxRate: 0,
        createdAt: new Date().toISOString(),
      };
      state.businesses.push(biz);
      defaultBusinessId = biz.id;
    }
    saveState(state);
    setCurrentUser(newUser.id);
    return {
      token: `static-${newUser.id}`,
      user: { id: newUser.id, name: newUser.name, email: newUser.email, phone: newUser.phone, role: newUser.role, isDemo: false },
      defaultBusinessId,
    };
  },

  parseVoiceRegistration: async (
    transcript: string,
    language: LanguageCode,
    step: 'full' | 'name' | 'business' | 'contact' | 'password' = 'full',
  ) => {
    const parsed = step === 'full' ? parseVoiceRegistration(transcript) : parseSingleVoiceField(step, transcript);
    const summaryParts = [
      parsed.name ? `Name ${parsed.name}` : '',
      parsed.businessName ? `Shop ${parsed.businessName}` : '',
      parsed.phone ? `Phone ${parsed.phone}` : '',
      parsed.email ? `Email ${parsed.email}` : '',
    ].filter(Boolean);
    const spokenText =
      summaryParts.length > 0
        ? language === 'en-IN'
          ? `Captured ${summaryParts.join(', ')}. Review and submit.`
          : `${summaryParts.join(', ')} capture ho gaya. Verify karke submit karein.`
        : 'Could not detect details cleanly; please speak again or type below.';
    return { parsed, spokenText, aiMode: 'deterministic' as const };
  },

  demoLogin: async () => {
    const state = loadState();
    const demo = state.users.find((u) => u.id === 'demo-user-1') || state.users[0];
    setCurrentUser(demo.id);
    return {
      token: `static-${demo.id}`,
      user: { id: demo.id, name: demo.name, email: demo.email, phone: demo.phone, role: demo.role, isDemo: demo.isDemo },
    };
  },

  logout: async () => {
    setCurrentUser(null);
    return { ok: true };
  },

  resetDemo: async () => {
    const fresh = buildInitialStaticState();
    saveState(fresh);
    setCurrentUser('demo-user-1');
    return { ok: true, message: 'Demo workspace reset to clean initial seed data.' };
  },

  getBusinesses: async () => {
    const state = loadState();
    const user = getCurrentUser(state);
    if (!user) return { businesses: [] };
    return { businesses: state.businesses.filter((b) => b.ownerId === user.id || (user.isDemo && b.isDemo)) };
  },

  createBusiness: async (payload: Partial<Business>) => {
    const state = loadState();
    const user = getCurrentUser(state);
    if (!user) throw new Error('Authentication required');
    const name = (payload.name || 'New Store').trim();
    const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'vyapar';
    const biz: Business = {
      id: uid('biz'),
      ownerId: user.id,
      name,
      type: payload.type || 'kirana',
      gstin: payload.gstin || '',
      phone: payload.phone || user.phone,
      address: payload.address || '',
      language: payload.language || 'hinglish',
      currency: 'INR',
      isDemo: Boolean(user.isDemo),
      upiId: payload.upiId || `${slug}@okaxis`,
      dailyPurchaseBudget: payload.dailyPurchaseBudget || 15000,
      taxRate: payload.taxRate || 0,
      createdAt: new Date().toISOString(),
    };
    state.businesses.push(biz);
    saveState(state);
    return { business: biz };
  },

  updateBusiness: async (id: string, payload: Partial<Business>) => {
    const state = loadState();
    const idx = state.businesses.findIndex((b) => b.id === id);
    if (idx === -1) throw new Error('Business not found');
    state.businesses[idx] = { ...state.businesses[idx], ...payload };
    saveState(state);
    return { ok: true };
  },

  getDashboard: async (businessId: string, days = 30): Promise<DashboardSummary> => {
    const state = loadState();
    const todayStr = new Date().toISOString().slice(0, 10);
    const yestStr = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const bizSales = state.sales.filter((s) => s.businessId === businessId);
    const bizCusts = state.customers.filter((c) => c.businessId === businessId);
    const bizProds = state.products.filter((p) => p.businessId === businessId);
    const bizExp = state.expenses.filter((e) => e.businessId === businessId);

    const todaySalesList = bizSales.filter((s) => s.createdAt.slice(0, 10) === todayStr);
    const todaySales = todaySalesList.reduce((acc, s) => acc + s.totalAmount, 0);
    const yesterdaySales = bizSales
      .filter((s) => s.createdAt.slice(0, 10) === yestStr)
      .reduce((acc, s) => acc + s.totalAmount, 0);
    const monthlyRevenue = bizSales.reduce((acc, s) => acc + s.totalAmount, 0);
    const totalExpenses = bizExp.reduce((acc, e) => acc + e.amount, 0);
    const outstandingUdhaar = bizCusts.reduce((acc, c) => acc + c.outstandingBalance, 0);
    const lowStockProducts = bizProds.filter((p) => p.stockQty <= p.minStockLevel);

    const trendMap = new Map<string, { sales: number; expenses: number }>();
    const sliceDays = Math.min(days, 14);
    for (let i = sliceDays - 1; i >= 0; i--) {
      const dStr = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
      trendMap.set(dStr, { sales: 0, expenses: 0 });
    }
    for (const s of bizSales) {
      const key = s.createdAt.slice(0, 10);
      const cur = trendMap.get(key);
      if (cur) cur.sales += s.totalAmount;
    }
    for (const e of bizExp) {
      const key = e.expenseDate.slice(0, 10);
      const cur = trendMap.get(key);
      if (cur) cur.expenses += e.amount;
    }

    const payTotals = { Cash: 0, UPI: 0, Card: 0, Udhaar: 0 };
    const topMap = new Map<string, { qty: number; revenue: number }>();
    for (const s of bizSales) {
      payTotals.Cash += s.payments.cash || 0;
      payTotals.UPI += s.payments.upi || 0;
      payTotals.Card += s.payments.card || 0;
      payTotals.Udhaar += s.payments.credit || 0;
      for (const it of s.items) {
        const cur = topMap.get(it.productName) || { qty: 0, revenue: 0 };
        cur.qty += it.quantity;
        cur.revenue += it.lineTotal;
        topMap.set(it.productName, cur);
      }
    }

    return {
      todaySales,
      todayTransactions: todaySalesList.length,
      yesterdaySales,
      monthlyRevenue,
      outstandingUdhaar,
      totalExpenses,
      estimatedProfit: Math.round(monthlyRevenue * 0.22 - totalExpenses),
      lowStockCount: lowStockProducts.length,
      inventoryValue: computeInventoryValue(bizProds).totalCostValue,
      salesTrend: Array.from(trendMap.entries()).map(([date, v]) => ({
        date: date.slice(5),
        sales: v.sales,
        expenses: v.expenses,
      })),
      paymentDistribution: Object.entries(payTotals).map(([method, amount]) => ({ method, amount })),
      topProducts: Array.from(topMap.entries())
        .map(([name, v]) => ({ name, qty: v.qty, revenue: v.revenue }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5),
      recentSales: bizSales.slice(0, 6),
      lowStockProducts,
      overdueCustomers: bizCusts.filter((c) => c.outstandingBalance > 0),
      recentAgentActivities: state.agentActivities.filter((a) => a.businessId === businessId).slice(0, 8),
    };
  },

  getProducts: async (businessId: string) => {
    const state = loadState();
    return { products: state.products.filter((p) => p.businessId === businessId) };
  },

  createProduct: async (businessId: string, payload: Partial<Product>) => {
    const state = loadState();
    const product: Product = {
      id: uid('prod'),
      businessId,
      sku: payload.sku || `SKU-${Math.floor(100 + Math.random() * 899)}`,
      name: (payload.name || 'New Item').trim(),
      category: payload.category || 'General',
      unit: payload.unit || 'unit',
      costPrice: Number(payload.costPrice || 0),
      sellingPrice: Number(payload.sellingPrice || 0),
      taxRate: Number(payload.taxRate || 0),
      stockQty: Number(payload.stockQty || 0),
      minStockLevel: Number(payload.minStockLevel || 5),
      isActive: true,
      updatedAt: new Date().toISOString(),
    };
    state.products.unshift(product);
    saveState(state);
    return { product };
  },

  updateProduct: async (businessId: string, id: string, payload: Partial<Product>) => {
    const state = loadState();
    const idx = state.products.findIndex((p) => p.id === id && p.businessId === businessId);
    if (idx === -1) throw new Error('Product not found');
    state.products[idx] = { ...state.products[idx], ...payload, updatedAt: new Date().toISOString() };
    saveState(state);
    return { product: state.products[idx] };
  },

  getInventory: async (businessId: string) => {
    const state = loadState();
    const products = state.products.filter((p) => p.businessId === businessId);
    const salesByProduct: Record<string, number> = {};
    for (const p of products) {
      salesByProduct[p.id] = Math.max(4, p.minStockLevel * 2);
    }
    const reorderRecommendations = computeReorderRecommendations(products, salesByProduct, 14);
    return { products, movements: [], reorderRecommendations };
  },

  adjustInventory: async (businessId: string, productId: string, deltaQty: number) => {
    const state = loadState();
    const prod = state.products.find((p) => p.id === productId && p.businessId === businessId);
    if (!prod) throw new Error('Product not found');
    prod.stockQty = Math.max(0, prod.stockQty + deltaQty);
    prod.updatedAt = new Date().toISOString();
    saveState(state);
    return { ok: true, stockQty: prod.stockQty };
  },

  getCustomers: async (businessId: string) => {
    const state = loadState();
    return { customers: state.customers.filter((c) => c.businessId === businessId) };
  },

  createCustomer: async (businessId: string, payload: Partial<Customer>) => {
    const state = loadState();
    const customer: Customer = {
      id: uid('cust'),
      businessId,
      name: (payload.name || 'Customer').trim(),
      phone: payload.phone || '',
      email: payload.email || '',
      segment: payload.segment || 'regular',
      creditLimit: Number(payload.creditLimit || 5000),
      totalSpent: 0,
      outstandingBalance: 0,
      lastPurchaseAt: null,
      createdAt: new Date().toISOString(),
    };
    state.customers.unshift(customer);
    saveState(state);
    return { customer };
  },

  getCredit: async (businessId: string) => {
    const state = loadState();
    return {
      entries: state.creditEntries.filter((e) => e.businessId === businessId),
      customers: state.customers.filter((c) => c.businessId === businessId),
    };
  },

  addCredit: async (
    businessId: string,
    payload: { customerId?: string; customerName?: string; amount: number; description?: string; dueDate?: string },
  ) => {
    const state = loadState();
    let cust =
      state.customers.find((c) => c.id === payload.customerId && c.businessId === businessId) ||
      state.customers.find(
        (c) =>
          c.businessId === businessId &&
          payload.customerName &&
          c.name.toLowerCase().includes(payload.customerName.toLowerCase()),
      );
    if (!cust) {
      cust = {
        id: uid('cust'),
        businessId,
        name: (payload.customerName || 'Walk-in Customer').trim(),
        phone: '',
        email: '',
        segment: 'regular',
        creditLimit: 5000,
        totalSpent: 0,
        outstandingBalance: 0,
        lastPurchaseAt: null,
        createdAt: new Date().toISOString(),
      };
      state.customers.unshift(cust);
    }
    const amt = Number(payload.amount);
    cust.outstandingBalance += amt;
    const entry: CreditEntry = {
      id: uid('cred'),
      businessId,
      customerId: cust.id,
      customerName: cust.name,
      customerPhone: cust.phone,
      entryType: 'credit_given',
      amount: amt,
      balanceAfter: cust.outstandingBalance,
      description: payload.description || 'Udhaar entry',
      dueDate: payload.dueDate || null,
      createdAt: new Date().toISOString(),
    };
    state.creditEntries.unshift(entry);
    saveState(state);
    return {
      entryId: entry.id,
      customerName: cust.name,
      newBalance: cust.outstandingBalance,
      anomalyWarning: cust.outstandingBalance > cust.creditLimit ? `Exceeded credit limit of ₹${cust.creditLimit}` : undefined,
    };
  },

  recordCreditPayment: async (
    businessId: string,
    customerOrCreditId: string,
    payload: { amount: number; paymentMethod: string; description?: string },
  ) => {
    const state = loadState();
    const cust = state.customers.find((c) => c.id === customerOrCreditId && c.businessId === businessId);
    if (!cust) throw new Error('Customer not found');
    const amt = Number(payload.amount);
    cust.outstandingBalance = Math.max(0, cust.outstandingBalance - amt);
    const entry: CreditEntry = {
      id: uid('cred'),
      businessId,
      customerId: cust.id,
      customerName: cust.name,
      customerPhone: cust.phone,
      entryType: 'payment_received',
      amount: amt,
      balanceAfter: cust.outstandingBalance,
      description: payload.description || `${payload.paymentMethod} repayment`,
      dueDate: null,
      createdAt: new Date().toISOString(),
    };
    state.creditEntries.unshift(entry);
    saveState(state);
    return { entryId: entry.id, customerName: cust.name, newBalance: cust.outstandingBalance };
  },

  getSales: async (businessId: string) => {
    const state = loadState();
    return { sales: state.sales.filter((s) => s.businessId === businessId) };
  },

  createSale: async (businessId: string, payload: Record<string, unknown>) => {
    const state = loadState();
    const items = (payload.items as SaleItem[]) || [];
    const discount = Number(payload.discount || 0);
    const taxRate = Number(payload.taxRate || 0);
    const subtotal = items.reduce((sum, it) => sum + Number(it.lineTotal || it.quantity * it.unitPrice), 0);
    const taxable = Math.max(0, subtotal - discount);
    const taxAmount = Math.round((taxable * taxRate) / 100);
    const totalAmount = taxable + taxAmount;
    const payments = (payload.payments as Sale['payments']) || { cash: totalAmount, upi: 0, card: 0, credit: 0 };
    const customerId = (payload.customerId as string) || null;
    const cust = customerId ? state.customers.find((c) => c.id === customerId) : undefined;
    const lowStockTriggered: string[] = [];

    for (const it of items) {
      if (it.productId) {
        const prod = state.products.find((p) => p.id === it.productId && p.businessId === businessId);
        if (prod) {
          prod.stockQty = Math.max(0, prod.stockQty - it.quantity);
          if (prod.stockQty <= prod.minStockLevel) lowStockTriggered.push(prod.name);
        }
      }
    }

    if (cust) {
      cust.totalSpent += totalAmount;
      cust.outstandingBalance += Number(payments.credit || 0);
      cust.lastPurchaseAt = new Date().toISOString();
    }

    state.invoiceSeq += 1;
    const sale: Sale = {
      id: uid('sale'),
      businessId,
      invoiceNo: `VV-${state.invoiceSeq}`,
      customerId,
      customerName: cust?.name || (payload.customerName as string) || 'Walk-in Customer',
      subtotal,
      discount,
      taxAmount,
      totalAmount,
      paymentStatus: payments.credit > 0 ? (payments.credit >= totalAmount ? 'credit' : 'partial') : 'paid',
      payments,
      items,
      notes: String(payload.notes || ''),
      createdAt: new Date().toISOString(),
    };
    state.sales.unshift(sale);
    saveState(state);
    return { sale, lowStockTriggered };
  },

  getInvoices: async (businessId: string) => {
    const state = loadState();
    const invoices = state.sales
      .filter((s) => s.businessId === businessId)
      .map((s) => ({
        id: `inv-${s.id}`,
        sale_id: s.id,
        invoice_no: s.invoiceNo,
        customer_name: s.customerName || 'Walk-in Customer',
        customer_phone: '',
        subtotal: s.subtotal,
        tax_amount: s.taxAmount,
        total_amount: s.totalAmount,
        issued_at: s.createdAt,
      }));
    return { invoices };
  },

  getExpenses: async (businessId: string) => {
    const state = loadState();
    return { expenses: state.expenses.filter((e) => e.businessId === businessId) };
  },

  createExpense: async (businessId: string, payload: Record<string, unknown>) => {
    const state = loadState();
    const exp: Expense = {
      id: uid('exp'),
      businessId,
      category: String(payload.category || 'Operations'),
      description: String(payload.description || 'Shop Expense'),
      amount: Number(payload.amount || 0),
      paymentMethod: (payload.paymentMethod as Expense['paymentMethod']) || 'cash',
      supplierId: (payload.supplierId as string) || null,
      expenseDate: String(payload.expenseDate || new Date().toISOString().slice(0, 10)),
      createdAt: new Date().toISOString(),
    };
    state.expenses.unshift(exp);
    saveState(state);
    return { id: exp.id, ok: true };
  },

  getSuppliers: async (businessId: string) => {
    const state = loadState();
    return {
      suppliers: state.suppliers.filter((s) => s.businessId === businessId),
      purchaseOrders: state.purchaseOrders.filter((p) => p.businessId === businessId),
    };
  },

  createSupplier: async (businessId: string, payload: Partial<Supplier>) => {
    const state = loadState();
    const sup: Supplier = {
      id: uid('sup'),
      businessId,
      name: (payload.name || 'New Supplier').trim(),
      phone: payload.phone || '',
      category: payload.category || 'Wholesale',
      address: payload.address || '',
      outstandingPayable: 0,
      createdAt: new Date().toISOString(),
    };
    state.suppliers.unshift(sup);
    saveState(state);
    return { id: sup.id, ok: true };
  },

  createPurchaseOrder: async (
    businessId: string,
    payload: { supplierId: string; items: { productId?: string; name: string; quantity: number; unitCost: number }[]; whatsappDraft: string },
  ) => {
    const state = loadState();
    const sup = state.suppliers.find((s) => s.id === payload.supplierId);
    const totalAmount = payload.items.reduce((sum, it) => sum + it.quantity * it.unitCost, 0);
    const po: PurchaseOrder = {
      id: uid('po'),
      businessId,
      supplierId: payload.supplierId,
      supplierName: sup?.name || 'Supplier',
      supplierPhone: sup?.phone,
      items: payload.items,
      totalAmount,
      status: 'draft',
      whatsappDraft: payload.whatsappDraft,
      createdAt: new Date().toISOString(),
    };
    state.purchaseOrders.unshift(po);
    saveState(state);
    return { id: po.id, totalAmount };
  },

  updatePurchaseOrderStatus: async (businessId: string, poId: string, status: string) => {
    const state = loadState();
    const po = state.purchaseOrders.find((p) => p.id === poId && p.businessId === businessId);
    if (po) {
      po.status = status as PurchaseOrder['status'];
      saveState(state);
    }
    return { ok: true };
  },

  sendVoiceCommand: async (
    businessId: string,
    transcript: string,
    language: LanguageCode,
  ): Promise<OrchestratorResponse> => {
    const state = loadState();
    const workflowId = uid('wf');
    const biz = state.businesses.find((b) => b.id === businessId);
    const custList = state.customers.filter((c) => c.businessId === businessId);
    const prodList = state.products.filter((p) => p.businessId === businessId);
    const parsed = parseVoiceCommandDeterministic(transcript, language, {
      customers: custList,
      products: prodList,
    });
    const e = parsed.entities;
    const fbList = state.feedback.filter((f) => f.businessId === businessId);

    const matchCust = e.customerName
      ? custList.find((c) => c.name.toLowerCase().includes(e.customerName!.toLowerCase()))
      : undefined;

    if (parsed.intent === 'GENERATE_UPI_QR') {
      const upiId = biz?.upiId || 'sharmakirna@okaxis';
      const amt = e.amount || 0;
      const custName = matchCust?.name || e.customerName || '';
      const note = custName ? `Payment from ${custName}` : 'Counter UPI Collection';
      const upiUri = buildUpiPayUri({
        upiId,
        payeeName: biz?.name || 'VyaparVani Merchant',
        amount: amt > 0 ? amt : undefined,
        note,
      });
      const msg = `${biz?.name || 'Store'} ke UPI ID ${upiId} par ${amt > 0 ? `${amt} rupaye ka ` : ''}UPI QR taiyaar hai${custName ? ` (${custName} ke liye)` : ''}. Scan karke payment confirm karein.`;
      logActivity(state, businessId, workflowId, 'sales', 'Vyapar Sales Agent', 'Generate UPI QR', transcript, msg);
      saveState(state);
      return {
        workflowId,
        intent: parsed.intent,
        aiMode: 'deterministic',
        spokenText: msg,
        displayText: msg,
        language,
        requiresConfirmation: false,
        data: { upiUri, upiId, amount: amt, customerId: matchCust?.id || null, customerName: custName, note },
        agentTrace: [{ agentId: 'sales', agentName: 'Vyapar Sales Agent', status: 'completed', action: 'Generate UPI QR', outputSummary: msg, durationMs: 12 }],
      };
    }

    if (parsed.intent === 'SET_UPI_ID') {
      const extracted = e.upiId || extractUpiIdFromText(transcript);
      if (!extracted || !isValidUpiId(extracted)) {
        const errText = 'Valid UPI ID detect nahi hui. Kripya bole: Set UPI ID yourstore@okaxis';
        return { workflowId, intent: parsed.intent, aiMode: 'deterministic', spokenText: errText, displayText: errText, language, requiresConfirmation: false, agentTrace: [] };
      }
      return {
        workflowId,
        intent: parsed.intent,
        aiMode: 'deterministic',
        spokenText: `Merchant UPI ID ko ${extracted} par update karein? Confirm dabayein.`,
        displayText: `Ready to set Merchant UPI ID to ${extracted}.`,
        language,
        requiresConfirmation: true,
        pendingAction: {
          actionType: 'SET_UPI_ID',
          title: 'Confirm Merchant UPI ID Update',
          summary: `Update ${biz?.name || 'Store'} UPI ID to ${extracted}`,
          payload: { upiId: extracted },
        },
        agentTrace: [{ agentId: 'finance', agentName: 'Finance Intelligence Agent', status: 'awaiting_confirmation', action: 'Set UPI ID', outputSummary: extracted, durationMs: 10 }],
      };
    }

    if (parsed.intent === 'PARSE_UPI_SCAN') {
      const decoded = parseUpiUri(transcript);
      const msg = decoded.valid
        ? `Scanned UPI QR for ${decoded.payeeName} (${decoded.upiId})${decoded.amount ? `, ₹${decoded.amount}` : ''}.`
        : decoded.error || 'Could not decode UPI link or VPA.';
      return {
        workflowId,
        intent: parsed.intent,
        aiMode: 'deterministic',
        spokenText: msg,
        displayText: msg,
        language,
        requiresConfirmation: false,
        data: { parsedUpi: decoded },
        agentTrace: [{ agentId: 'vani', agentName: 'Vani Voice Agent', status: 'completed', action: 'Decode UPI QR', outputSummary: msg, durationMs: 10 }],
      };
    }

    if (parsed.intent === 'ADD_FEEDBACK') {
      const rating = e.rating || 5;
      const sentiment = deriveFeedbackSentiment(rating);
      const custName = matchCust?.name || e.customerName || 'Walk-in Customer';
      const comment = e.description || transcript;
      const category = e.feedbackCategory || 'service';
      return {
        workflowId,
        intent: parsed.intent,
        aiMode: 'deterministic',
        spokenText: `${custName} ka ${rating}-star ${sentiment} feedback save karein? Confirm karein.`,
        displayText: `Ready to log ${rating}-star ${sentiment} feedback from ${custName}.`,
        language,
        requiresConfirmation: true,
        pendingAction: {
          actionType: 'ADD_FEEDBACK',
          title: 'Confirm Customer Feedback',
          summary: `${custName} · ${rating}/5 (${sentiment}) — "${comment}"`,
          payload: {
            customerId: matchCust?.id || null,
            customerName: custName,
            rating,
            sentiment,
            category,
            comment,
            source: 'voice',
          },
        },
        agentTrace: [{ agentId: 'crm', agentName: 'Customer Relationship Agent', status: 'awaiting_confirmation', action: 'Draft Feedback', outputSummary: `${rating}/5 from ${custName}`, durationMs: 11 }],
      };
    }

    if (parsed.intent === 'QUERY_FEEDBACK') {
      const count = fbList.length;
      const avg = count > 0 ? Number((fbList.reduce((s, f) => s + f.rating, 0) / count).toFixed(1)) : 0;
      const openCount = fbList.filter((f) => f.status === 'open').length;
      const msg = count === 0
        ? 'Abhi koi customer feedback record nahi hai.'
        : `Total ${count} customer reviews hain, average rating ${avg} out of 5 stars, aur ${openCount} open follow-ups baki hain.`;
      logActivity(state, businessId, workflowId, 'crm', 'Customer Relationship Agent', 'Feedback Summary', transcript, msg);
      saveState(state);
      return {
        workflowId,
        intent: parsed.intent,
        aiMode: 'deterministic',
        spokenText: msg,
        displayText: msg,
        language,
        requiresConfirmation: false,
        data: { count, avgRating: avg, openCount },
        agentTrace: [{ agentId: 'crm', agentName: 'Customer Relationship Agent', status: 'completed', action: 'Feedback Summary', outputSummary: msg, durationMs: 11 }],
      };
    }

    if (parsed.intent === 'ADD_CREDIT' && e.amount) {
      const custName = matchCust?.name || e.customerName || 'Walk-in Customer';
      return {
        workflowId,
        intent: parsed.intent,
        aiMode: 'deterministic',
        spokenText: `${custName} ke khate mein ₹${e.amount} udhaar add karein? Confirm karein.`,
        displayText: `Confirm ₹${e.amount} udhaar for ${custName}.`,
        language,
        requiresConfirmation: true,
        pendingAction: {
          actionType: 'ADD_CREDIT',
          title: 'Confirm Udhaar Credit Entry',
          summary: `Add ₹${e.amount} credit for ${custName}`,
          payload: { customerId: matchCust?.id, customerName: custName, amount: e.amount, description: transcript },
        },
        agentTrace: [{ agentId: 'udhar', agentName: 'Udhar Credit Agent', status: 'awaiting_confirmation', action: 'Draft Udhaar', outputSummary: `₹${e.amount} for ${custName}`, durationMs: 12 }],
      };
    }

    if (parsed.intent === 'RECORD_PAYMENT' && e.amount) {
      const custName = matchCust?.name || e.customerName || custList[0]?.name || 'Customer';
      return {
        workflowId,
        intent: parsed.intent,
        aiMode: 'deterministic',
        spokenText: `${custName} se ₹${e.amount} jama record karein? Confirm karein.`,
        displayText: `Confirm ₹${e.amount} ${e.paymentMethod || 'cash'} payment from ${custName}.`,
        language,
        requiresConfirmation: true,
        pendingAction: {
          actionType: 'RECORD_PAYMENT',
          title: 'Confirm Udhaar Repayment',
          summary: `Record ₹${e.amount} payment from ${custName}`,
          payload: { customerId: matchCust?.id, customerName: custName, amount: e.amount, paymentMethod: e.paymentMethod || 'cash' },
        },
        agentTrace: [{ agentId: 'udhar', agentName: 'Udhar Credit Agent', status: 'awaiting_confirmation', action: 'Draft Repayment', outputSummary: `₹${e.amount} from ${custName}`, durationMs: 12 }],
      };
    }

    if (parsed.intent === 'CREATE_SALE') {
      const matchedProd = e.productQuery
        ? prodList.find((p) => p.name.toLowerCase().includes(e.productQuery!.toLowerCase()))
        : prodList[0];
      const qty = e.quantity || 1;
      const amt = e.amount || (matchedProd ? matchedProd.sellingPrice * qty : 100);
      const method = e.paymentMethod || 'cash';
      return {
        workflowId,
        intent: parsed.intent,
        aiMode: 'deterministic',
        spokenText: `${matchedProd?.name || 'Counter Sale'} ₹${amt} (${method}) bill confirm karein.`,
        displayText: `Ready to create ₹${amt} ${method.toUpperCase()} bill${matchCust ? ` for ${matchCust.name}` : ''}.`,
        language,
        requiresConfirmation: true,
        pendingAction: {
          actionType: 'CREATE_SALE',
          title: 'Confirm Counter Sale Bill',
          summary: `${qty} × ${matchedProd?.name || 'Counter Item'} · ₹${amt} (${method.toUpperCase()})`,
          payload: {
            customerId: matchCust?.id || null,
            customerName: matchCust?.name || e.customerName || 'Walk-in Customer',
            productId: matchedProd?.id || null,
            productName: matchedProd?.name || 'Voice Counter Sale',
            quantity: qty,
            amount: amt,
            paymentMethod: method,
          },
        },
        agentTrace: [{ agentId: 'sales', agentName: 'Vyapar Sales Agent', status: 'awaiting_confirmation', action: 'Draft Sale Bill', outputSummary: `₹${amt} (${method})`, durationMs: 15 }],
      };
    }

    if (parsed.intent === 'ADD_EXPENSE' && e.amount) {
      return {
        workflowId,
        intent: parsed.intent,
        aiMode: 'deterministic',
        spokenText: `₹${e.amount} ka expense add karein? Confirm karein.`,
        displayText: `Confirm ₹${e.amount} shop expense.`,
        language,
        requiresConfirmation: true,
        pendingAction: {
          actionType: 'ADD_EXPENSE',
          title: 'Confirm Expense Entry',
          summary: `${transcript} · ₹${e.amount}`,
          payload: { category: 'Operations', description: transcript, amount: e.amount, paymentMethod: e.paymentMethod || 'cash' },
        },
        agentTrace: [{ agentId: 'finance', agentName: 'Finance Intelligence Agent', status: 'awaiting_confirmation', action: 'Draft Expense', outputSummary: `₹${e.amount}`, durationMs: 12 }],
      };
    }

    // Default / Query responses using live browser state
    const dash = await staticBrowserApi.getDashboard(businessId);
    const lowNames = dash.lowStockProducts.map((p) => `${p.name} (${p.stockQty})`).join(', ') || 'All items healthy';
    let reply = `Aaj ki total sales ₹${dash.todaySales} hai (${dash.todayTransactions} bills). Total udhaar baaki ₹${dash.outstandingUdhaar} hai aur ${dash.lowStockCount} items low stock hain (${lowNames}).`;
    if (parsed.intent === 'QUERY_LOW_STOCK' || parsed.intent === 'QUERY_STOCK') {
      reply = `Low stock alerts (${dash.lowStockCount}): ${lowNames}.`;
    } else if (parsed.intent === 'QUERY_CUSTOMER_BALANCE' && matchCust) {
      reply = `${matchCust.name} ka udhaar balance ₹${matchCust.outstandingBalance} hai.`;
    } else if (parsed.intent === 'DRAFT_WHATSAPP') {
      const target = matchCust || dash.overdueCustomers[0];
      reply = target
        ? `WhatsApp draft ready for ${target.name}: "Namaste ${target.name} ji, ${biz?.name} par aapka ₹${target.outstandingBalance} udhaar baaki hai. Kripya UPI (${biz?.upiId || 'sharmakirna@okaxis'}) par pay karein."`
        : 'Koi overdue customer nahi hai.';
    }

    logActivity(state, businessId, workflowId, 'vani', 'Vani Voice Agent', parsed.intent, transcript, reply);
    saveState(state);
    return {
      workflowId,
      intent: parsed.intent,
      aiMode: 'deterministic',
      spokenText: reply,
      displayText: reply,
      language,
      requiresConfirmation: false,
      agentTrace: [{ agentId: 'vani', agentName: 'Vani Voice Agent', status: 'completed', action: parsed.intent, outputSummary: reply, durationMs: 16 }],
    };
  },

  confirmAgentAction: async (
    businessId: string,
    payload: { workflowId: string; actionType: string; payload: Record<string, unknown> },
  ) => {
    const p = payload.payload;
    if (payload.actionType === 'SET_UPI_ID') {
      await staticBrowserApi.updateBusiness(businessId, { upiId: String(p.upiId) });
      return { message: `Merchant UPI ID updated to ${p.upiId}.`, result: { upiId: p.upiId } };
    }
    if (payload.actionType === 'ADD_FEEDBACK') {
      const res = await staticBrowserApi.createFeedback(businessId, {
        customerId: (p.customerId as string) || null,
        customerName: String(p.customerName || 'Walk-in Customer'),
        rating: Number(p.rating || 5),
        sentiment: (p.sentiment as CustomerFeedback['sentiment']) || 'positive',
        category: (p.category as CustomerFeedback['category']) || 'service',
        comment: String(p.comment || ''),
        source: 'voice',
      });
      return {
        message: `Saved ${res.feedback.rating}-star feedback from ${res.feedback.customerName}.`,
        result: { feedback: res.feedback },
        undoToken: { entityType: 'feedback', entityId: res.feedback.id },
      };
    }
    if (payload.actionType === 'ADD_CREDIT') {
      const r = await staticBrowserApi.addCredit(businessId, {
        customerId: p.customerId as string | undefined,
        customerName: p.customerName as string | undefined,
        amount: Number(p.amount),
        description: String(p.description || ''),
      });
      return {
        message: `Added ₹${p.amount} udhaar for ${r.customerName} (Balance ₹${r.newBalance}).`,
        result: r,
        undoToken: { entityType: 'credit_ledger', entityId: r.entryId },
      };
    }
    if (payload.actionType === 'RECORD_PAYMENT') {
      const state = loadState();
      const target =
        state.customers.find((c) => c.id === p.customerId) ||
        state.customers.find((c) => c.businessId === businessId && c.name.toLowerCase().includes(String(p.customerName || '').toLowerCase()));
      if (!target) throw new Error('Customer not found');
      const r = await staticBrowserApi.recordCreditPayment(businessId, target.id, {
        amount: Number(p.amount),
        paymentMethod: String(p.paymentMethod || 'cash'),
      });
      return {
        message: `Recorded ₹${p.amount} repayment from ${r.customerName} (New balance ₹${r.newBalance}).`,
        result: r,
        undoToken: { entityType: 'credit_ledger', entityId: r.entryId },
      };
    }
    if (payload.actionType === 'CREATE_SALE') {
      const amt = Number(p.amount || 0);
      const m = String(p.paymentMethod || 'cash');
      const payments = {
        cash: m === 'cash' ? amt : 0,
        upi: m === 'upi' ? amt : 0,
        card: m === 'card' ? amt : 0,
        credit: m === 'credit' ? amt : 0,
      };
      const r = await staticBrowserApi.createSale(businessId, {
        customerId: p.customerId || null,
        customerName: p.customerName,
        items: [{ productId: p.productId || null, productName: String(p.productName || 'Sale Item'), quantity: Number(p.quantity || 1), unitPrice: amt, lineTotal: amt }],
        payments,
      });
      return { message: `Saved Invoice ${r.sale.invoiceNo} for ₹${r.sale.totalAmount}.`, result: { sale: r.sale } };
    }
    if (payload.actionType === 'ADD_EXPENSE') {
      const r = await staticBrowserApi.createExpense(businessId, p);
      return {
        message: `Recorded ₹${p.amount} expense.`,
        result: r,
        undoToken: { entityType: 'expense', entityId: r.id },
      };
    }
    return { message: 'Confirmed action.', result: {} };
  },

  undoAgentAction: async (_businessId: string, entityType: string, entityId: string) => {
    const state = loadState();
    if (entityType === 'feedback') {
      state.feedback = state.feedback.filter((f) => f.id !== entityId);
      saveState(state);
      return { ok: true, message: 'Undid last customer feedback entry.' };
    }
    if (entityType === 'expense') {
      state.expenses = state.expenses.filter((e) => e.id !== entityId);
      saveState(state);
      return { ok: true, message: 'Undid last expense entry.' };
    }
    if (entityType === 'credit_ledger') {
      const entry = state.creditEntries.find((e) => e.id === entityId);
      if (entry) {
        const cust = state.customers.find((c) => c.id === entry.customerId);
        if (cust) {
          cust.outstandingBalance = Math.max(
            0,
            cust.outstandingBalance + (entry.entryType === 'credit_given' ? -entry.amount : entry.amount),
          );
        }
        state.creditEntries = state.creditEntries.filter((e) => e.id !== entityId);
        saveState(state);
      }
      return { ok: true, message: 'Undid last credit ledger transaction.' };
    }
    return { ok: true, message: 'Action undone.' };
  },

  getAgentStatus: async (businessId: string) => {
    const state = loadState();
    const activities = state.agentActivities.filter((a) => a.businessId === businessId);
    const agents: (AgentDefinition & { runCount?: number; lastAction?: string | null; lastOutput?: string | null; lastDurationMs?: number | null; lastRunAt?: string | null })[] =
      AGENT_PROFILES.map((p) => {
        const recent = activities.filter((a) => a.agentId === p.id);
        return {
          id: p.id,
          name: p.name,
          role: p.specialty,
          responsibilities: [p.headline],
          tools: ['Voice NLU', 'Browser Ledger', 'TTS Reply'],
          status: 'idle',
          runCount: recent.length,
          lastAction: recent[0]?.action || null,
          lastOutput: recent[0]?.outputSummary || null,
          lastDurationMs: recent[0]?.durationMs || null,
          lastRunAt: recent[0]?.createdAt || null,
        };
      });
    return { aiConfigured: false, aiMode: 'deterministic' as const, model: 'vyaparvani-local-nlu', agents, activities };
  },

  runSingleAgent: async (businessId: string, agentId: string, language: LanguageCode, prompt?: string) => {
    if (prompt?.trim()) {
      const orch = await staticBrowserApi.sendVoiceCommand(businessId, prompt, language);
      const profile = AGENT_PROFILES.find((a) => a.id === agentId) || AGENT_PROFILES[0];
      return {
        agentId: profile.id,
        agentName: profile.name,
        aiMode: 'deterministic' as const,
        action: orch.intent,
        summary: orch.displayText,
        spokenText: orch.spokenText,
        durationMs: 14,
        data: orch.data || {},
        orchestratorResponse: orch,
      };
    }
    const dash = await staticBrowserApi.getDashboard(businessId);
    const profile = AGENT_PROFILES.find((a) => a.id === agentId) || AGENT_PROFILES[0];
    const summary = `${profile.name}: Today sales ₹${dash.todaySales}, Udhaar due ₹${dash.outstandingUdhaar}, Low stock alerts: ${dash.lowStockCount}.`;
    return {
      agentId: profile.id,
      agentName: profile.name,
      aiMode: 'deterministic' as const,
      action: 'Health Diagnostic',
      summary,
      spokenText: summary,
      durationMs: 12,
      data: { todaySales: dash.todaySales, outstandingUdhaar: dash.outstandingUdhaar },
    };
  },

  runAllAgents: async (businessId: string, language: LanguageCode) => {
    const results = await Promise.all(
      AGENT_PROFILES.map((p) => staticBrowserApi.runSingleAgent(businessId, p.id, language)),
    );
    return {
      workflowId: uid('sweep'),
      aiMode: 'deterministic' as const,
      totalDurationMs: 42,
      results,
    };
  },

  getNotifications: async (businessId: string) => {
    const state = loadState();
    return { notifications: state.notifications.filter((n) => n.businessId === businessId) };
  },

  markNotificationsRead: async (businessId: string) => {
    const state = loadState();
    state.notifications.forEach((n) => {
      if (n.businessId === businessId) n.isRead = true;
    });
    saveState(state);
    return { ok: true };
  },

  getAuditLogs: async (businessId: string) => {
    const state = loadState();
    return { logs: state.auditLogs.filter((l) => l.businessId === businessId) };
  },

  syncOfflineQueue: async (_businessId: string, transactions: unknown[]) => {
    return {
      synced: transactions.map((_, idx) => `tx-${idx}`),
      skippedDuplicates: [],
      errors: [],
    };
  },

  getRestaurantOverview: async (businessId: string) => {
    const state = loadState();
    return {
      tables: state.restaurantTables.filter((t) => t.businessId === businessId),
      orders: state.restaurantOrders.filter((o) => o.businessId === businessId),
    };
  },

  createRestaurantOrder: async (
    businessId: string,
    tableNumber: number,
    items: { productId?: string; name: string; quantity: number; price: number }[],
  ) => {
    const state = loadState();
    const totalAmount = items.reduce((sum, it) => sum + it.quantity * it.price, 0);
    const tbl = state.restaurantTables.find((t) => t.businessId === businessId && t.tableNumber === tableNumber);
    if (tbl) tbl.status = 'occupied';
    const order: RestaurantOrder = {
      id: uid('rord'),
      businessId,
      tableId: tbl?.id || `tbl-${tableNumber}`,
      tableNumber,
      items,
      totalAmount,
      kitchenStatus: 'pending',
      paymentStatus: 'unpaid',
      createdAt: new Date().toISOString(),
    };
    state.restaurantOrders.unshift(order);
    saveState(state);
    return { id: order.id, totalAmount };
  },

  updateRestaurantOrder: async (
    businessId: string,
    orderId: string,
    payload: { kitchenStatus?: string; paymentStatus?: string },
  ) => {
    const state = loadState();
    const ord = state.restaurantOrders.find((o) => o.id === orderId && o.businessId === businessId);
    if (ord) {
      if (payload.kitchenStatus) ord.kitchenStatus = payload.kitchenStatus as RestaurantOrder['kitchenStatus'];
      if (payload.paymentStatus) ord.paymentStatus = payload.paymentStatus as RestaurantOrder['paymentStatus'];
      saveState(state);
    }
    return { ok: true };
  },

  getBoutiqueVariants: async (businessId: string) => {
    const state = loadState();
    return { variants: state.boutiqueVariants.filter((v) => v.businessId === businessId) };
  },

  createBoutiqueVariant: async (businessId: string, payload: Partial<BoutiqueVariant>) => {
    const state = loadState();
    const v: BoutiqueVariant = {
      id: uid('bv'),
      businessId,
      productId: payload.productId || null,
      garmentName: payload.garmentName || 'Custom Ethnic Suit',
      size: payload.size || 'M',
      color: payload.color || 'Maroon',
      fabric: payload.fabric || 'Silk',
      price: Number(payload.price || 1500),
      stockQty: Number(payload.stockQty || 1),
      customerName: payload.customerName || 'Walk-in',
      measurements: payload.measurements || {},
      alterationStatus: payload.alterationStatus || 'pending',
      orderStatus: payload.orderStatus || 'ordered',
    };
    state.boutiqueVariants.unshift(v);
    saveState(state);
    return { id: v.id, ok: true };
  },

  updateBoutiqueVariant: async (businessId: string, id: string, payload: Partial<BoutiqueVariant>) => {
    const state = loadState();
    const idx = state.boutiqueVariants.findIndex((v) => v.id === id && v.businessId === businessId);
    if (idx !== -1) {
      state.boutiqueVariants[idx] = { ...state.boutiqueVariants[idx], ...payload };
      saveState(state);
    }
    return { ok: true };
  },

  getFeedback: async (businessId: string) => {
    const state = loadState();
    const list = state.feedback
      .filter((f) => f.businessId === businessId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const totalCount = list.length;
    const avgRating = totalCount > 0 ? Number((list.reduce((s, f) => s + f.rating, 0) / totalCount).toFixed(1)) : 0;
    return {
      feedback: list,
      stats: {
        avgRating,
        totalCount,
        positiveCount: list.filter((f) => f.sentiment === 'positive').length,
        neutralCount: list.filter((f) => f.sentiment === 'neutral').length,
        negativeCount: list.filter((f) => f.sentiment === 'negative').length,
        openCount: list.filter((f) => f.status === 'open').length,
      },
    };
  },

  createFeedback: async (
    businessId: string,
    payload: {
      customerId?: string | null;
      customerName?: string;
      rating: number;
      sentiment?: 'positive' | 'neutral' | 'negative';
      category?: 'store' | 'delivery' | 'quality' | 'pricing' | 'service';
      comment: string;
      source?: 'voice' | 'manual';
    },
  ) => {
    const state = loadState();
    const rating = Math.min(5, Math.max(1, Math.round(Number(payload.rating || 5))));
    const fb: CustomerFeedback = {
      id: uid('fb'),
      businessId,
      customerId: payload.customerId || null,
      customerName: (payload.customerName || 'Walk-in Customer').trim(),
      rating,
      sentiment: payload.sentiment || deriveFeedbackSentiment(rating),
      category: payload.category || 'store',
      comment: payload.comment.trim(),
      status: 'open',
      source: payload.source || 'manual',
      createdAt: new Date().toISOString(),
    };
    state.feedback.unshift(fb);
    saveState(state);
    return { feedback: fb };
  },

  updateFeedbackStatus: async (businessId: string, id: string, status: 'open' | 'resolved') => {
    const state = loadState();
    const item = state.feedback.find((f) => f.id === id && f.businessId === businessId);
    if (!item) throw new Error('Feedback entry not found.');
    item.status = status;
    saveState(state);
    return { ok: true, status };
  },

  markUpiPaid: async (
    businessId: string,
    payload: {
      mode: 'sale' | 'repayment';
      amount: number;
      customerId?: string | null;
      customerName?: string;
      note?: string;
      upiRef?: string;
    },
  ) => {
    const amt = Number(payload.amount);
    if (payload.mode === 'repayment' && payload.customerId) {
      const r = await staticBrowserApi.recordCreditPayment(businessId, payload.customerId, {
        amount: amt,
        paymentMethod: 'upi',
        description: `${payload.note || 'UPI QR Payment'} ${payload.upiRef ? `(${payload.upiRef})` : ''}`.trim(),
      });
      return {
        mode: 'repayment',
        message: `UPI payment of ₹${amt} recorded against ${r.customerName}'s Udhaar ledger (New balance ₹${r.newBalance}).`,
        result: r as unknown as Record<string, unknown>,
      };
    }
    const saleRes = await staticBrowserApi.createSale(businessId, {
      customerId: payload.customerId || null,
      customerName: payload.customerName || 'Walk-in UPI Customer',
      items: [{ productId: null, productName: payload.note || 'UPI QR Counter Collection', quantity: 1, unitPrice: amt, lineTotal: amt }],
      payments: { cash: 0, upi: amt, card: 0, credit: 0 },
      notes: payload.upiRef ? `UPI Ref: ${payload.upiRef}` : 'Collected via VyaparVani UPI Scanner',
    });
    return {
      mode: 'sale',
      message: `UPI payment of ₹${amt} confirmed and saved as Invoice ${saleRes.sale.invoiceNo}.`,
      sale: saleRes.sale,
    };
  },
};
