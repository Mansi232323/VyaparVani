export type BusinessType =
  | 'kirana'
  | 'boutique'
  | 'restaurant'
  | 'wholesale'
  | 'retail'
  | 'service';

export type LanguageCode =
  | 'hi-IN'
  | 'en-IN'
  | 'hinglish'
  | 'bn-IN'
  | 'ta-IN'
  | 'te-IN'
  | 'mr-IN'
  | 'gu-IN'
  | 'pa-IN'
  | 'kn-IN'
  | 'ml-IN'
  | 'or-IN';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'owner' | 'manager' | 'staff';
  isDemo?: boolean;
}

export interface Business {
  id: string;
  ownerId: string;
  name: string;
  type: BusinessType;
  gstin: string;
  phone: string;
  address: string;
  language: LanguageCode;
  currency: string;
  isDemo: boolean;
  upiId?: string;
  dailyPurchaseBudget?: number;
  taxRate?: number;
  createdAt: string;
}

export interface Product {
  id: string;
  businessId: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  costPrice: number;
  sellingPrice: number;
  taxRate: number;
  stockQty: number;
  minStockLevel: number;
  isActive: boolean;
  updatedAt: string;
}

export interface Customer {
  id: string;
  businessId: string;
  name: string;
  phone: string;
  email: string;
  segment: 'vip' | 'regular' | 'at_risk' | 'new';
  creditLimit: number;
  totalSpent: number;
  outstandingBalance: number;
  lastPurchaseAt: string | null;
  createdAt: string;
}

export interface SaleItem {
  id?: string;
  productId: string | null;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface PaymentSplit {
  cash: number;
  upi: number;
  card: number;
  credit: number;
}

export interface Sale {
  id: string;
  businessId: string;
  invoiceNo: string;
  customerId: string | null;
  customerName?: string;
  subtotal: number;
  discount: number;
  taxAmount: number;
  totalAmount: number;
  paymentStatus: 'paid' | 'partial' | 'credit';
  payments: PaymentSplit;
  items: SaleItem[];
  notes: string;
  createdAt: string;
}

export interface CreditEntry {
  id: string;
  businessId: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  entryType: 'credit_given' | 'payment_received';
  amount: number;
  balanceAfter: number;
  description: string;
  dueDate: string | null;
  createdAt: string;
}

export interface Expense {
  id: string;
  businessId: string;
  category: string;
  description: string;
  amount: number;
  paymentMethod: 'cash' | 'upi' | 'card' | 'bank';
  supplierId: string | null;
  supplierName?: string;
  expenseDate: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  businessId: string;
  name: string;
  phone: string;
  category: string;
  address: string;
  outstandingPayable: number;
  createdAt: string;
}

export interface PurchaseOrder {
  id: string;
  businessId: string;
  supplierId: string;
  supplierName: string;
  supplierPhone?: string;
  items: { productId?: string; name: string; quantity: number; unitCost: number }[];
  totalAmount: number;
  status: 'draft' | 'sent' | 'received';
  whatsappDraft: string;
  createdAt: string;
}

export interface RestaurantTable {
  id: string;
  businessId: string;
  tableNumber: number;
  seats: number;
  status: 'available' | 'occupied' | 'reserved';
}

export interface RestaurantOrder {
  id: string;
  businessId: string;
  tableId: string;
  tableNumber: number;
  items: { productId?: string; name: string; quantity: number; price: number }[];
  totalAmount: number;
  kitchenStatus: 'pending' | 'preparing' | 'ready' | 'served';
  paymentStatus: 'unpaid' | 'paid';
  createdAt: string;
}

export interface BoutiqueVariant {
  id: string;
  businessId: string;
  productId: string | null;
  garmentName: string;
  size: string;
  color: string;
  fabric: string;
  price: number;
  stockQty: number;
  customerName: string;
  measurements: {
    chest?: string;
    waist?: string;
    length?: string;
    shoulder?: string;
    notes?: string;
  };
  alterationStatus: 'none' | 'pending' | 'in_progress' | 'ready';
  orderStatus: 'catalogue' | 'ordered' | 'delivered';
}

export type AgentId =
  | 'vani'
  | 'sales'
  | 'udhar'
  | 'stock'
  | 'finance'
  | 'crm'
  | 'strategy';

export interface AgentDefinition {
  id: AgentId;
  name: string;
  role: string;
  responsibilities: string[];
  tools: string[];
  status: 'idle' | 'active' | 'awaiting_confirmation';
}

export interface AgentActivity {
  id: string;
  businessId: string;
  workflowId: string;
  agentId: AgentId;
  agentName: string;
  action: string;
  inputSummary: string;
  outputSummary: string;
  status: 'completed' | 'awaiting_confirmation' | 'error';
  durationMs: number;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  businessId: string;
  userId: string;
  userName: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  businessId: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface CustomerFeedback {
  id: string;
  businessId: string;
  customerId: string | null;
  customerName: string;
  rating: number;
  sentiment: 'positive' | 'neutral' | 'negative';
  category: 'store' | 'delivery' | 'quality' | 'pricing' | 'service';
  comment: string;
  status: 'open' | 'resolved';
  source: 'voice' | 'manual';
  createdAt: string;
}

export interface PendingVoiceAction {
  actionType:
    | 'ADD_CREDIT'
    | 'RECORD_PAYMENT'
    | 'CREATE_SALE'
    | 'ADD_EXPENSE'
    | 'RESTAURANT_ORDER'
    | 'CREATE_PURCHASE_ORDER'
    | 'ADD_CUSTOMER'
    | 'ADD_SUPPLIER'
    | 'ADD_PRODUCT'
    | 'ADJUST_STOCK'
    | 'BOUTIQUE_ADD_VARIANT'
    | 'ADD_FEEDBACK'
    | 'SET_UPI_ID';
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  warnings?: string[];
}

export interface AgentStepTrace {
  agentId: AgentId;
  agentName: string;
  status: 'completed' | 'awaiting_confirmation' | 'error';
  action: string;
  outputSummary: string;
  durationMs: number;
}

export interface OrchestratorResponse {
  workflowId: string;
  intent: string;
  aiMode: 'gemini' | 'deterministic';
  spokenText: string;
  displayText: string;
  language: LanguageCode;
  requiresConfirmation: boolean;
  pendingAction?: PendingVoiceAction;
  data?: Record<string, unknown>;
  agentTrace: AgentStepTrace[];
  undoable?: boolean;
}

export interface ReorderRecommendation {
  productId: string;
  productName: string;
  category: string;
  unit: string;
  currentStock: number;
  minStockLevel: number;
  dailyVelocity: number;
  daysRemaining: number;
  urgency: 'critical' | 'high' | 'normal';
  suggestedOrderQty: number;
  estimatedCost: number;
}

export interface OfflineQueuedTransaction {
  clientTxId: string;
  businessId: string;
  kind: 'sale' | 'credit' | 'credit_payment' | 'expense';
  label: string;
  amount: number;
  endpoint: string;
  method: 'POST';
  body: Record<string, unknown>;
  createdAt: string;
  status: 'queued' | 'syncing' | 'failed';
  errorMessage?: string;
}

export interface DashboardSummary {
  todaySales: number;
  todayTransactions: number;
  yesterdaySales: number;
  monthlyRevenue: number;
  outstandingUdhaar: number;
  totalExpenses: number;
  estimatedProfit: number;
  lowStockCount: number;
  inventoryValue: number;
  salesTrend: { date: string; sales: number; expenses: number }[];
  paymentDistribution: { method: string; amount: number }[];
  topProducts: { name: string; qty: number; revenue: number }[];
  recentSales: Sale[];
  lowStockProducts: Product[];
  overdueCustomers: Customer[];
  recentAgentActivities: AgentActivity[];
}
