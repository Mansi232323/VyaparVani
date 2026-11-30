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
  ReorderRecommendation,
  RestaurantOrder,
  RestaurantTable,
  Sale,
  Supplier,
  User,
} from '../types/index';
import { staticBrowserApi } from './staticBrowserApi';

export function isStaticPagesMode(): boolean {
  if (import.meta.env.VITE_GITHUB_PAGES === 'true') return true;
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('github.io')) return true;
  return false;
}

let memoryToken: string | null = null;

export function setMemoryToken(token: string | null): void {
  memoryToken = token;
}

export function getMemoryToken(): string | null {
  return memoryToken;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }

  const res = await fetch(`/api${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errData = (await res.json()) as { error?: string };
      if (errData.error) message = errData.error;
    } catch {
      // ignore non-json errors
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

const serverApi = {
  // Auth & Businesses
  getSession: () => request<{ authenticated: boolean; user: User | null }>('/auth/session'),
  getMe: () => request<{ user: User }>('/auth/me'),
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    role?: 'owner' | 'manager' | 'staff';
    businessName?: string;
    businessType?: string;
    language?: LanguageCode;
  }) =>
    request<{ token: string; user: User; defaultBusinessId: string | null }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  parseVoiceRegistration: (transcript: string, language: LanguageCode, step: 'full' | 'name' | 'business' | 'contact' | 'password' = 'full') =>
    request<{
      parsed: {
        name?: string;
        email?: string;
        phone?: string;
        role?: 'owner' | 'manager' | 'staff';
        businessName?: string;
        businessType?: string;
        language?: LanguageCode;
        password?: string;
        confidenceFields: string[];
        missingFields: string[];
      };
      spokenText: string;
      aiMode: 'gemini' | 'deterministic';
    }>('/auth/voice-register-parse', {
      method: 'POST',
      body: JSON.stringify({ transcript, language, step }),
    }),
  demoLogin: () =>
    request<{ token: string; user: User }>('/auth/demo', { method: 'POST' }),
  logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  resetDemo: () => request<{ ok: boolean; message: string }>('/demo/reset', { method: 'POST' }),

  getBusinesses: () => request<{ businesses: Business[] }>('/businesses'),
  createBusiness: (payload: Partial<Business>) =>
    request<{ business: Business }>('/businesses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateBusiness: (id: string, payload: Partial<Business>) =>
    request<{ ok: boolean }>(`/businesses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Dashboard
  getDashboard: (businessId: string, days = 30) =>
    request<DashboardSummary>(`/dashboard?businessId=${encodeURIComponent(businessId)}&days=${days}`),

  // Products & Inventory
  getProducts: (businessId: string) =>
    request<{ products: Product[] }>(`/products?businessId=${encodeURIComponent(businessId)}`),
  createProduct: (businessId: string, payload: Partial<Product>) =>
    request<{ product: Product }>(`/products?businessId=${encodeURIComponent(businessId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateProduct: (businessId: string, id: string, payload: Partial<Product>) =>
    request<{ product: Product }>(`/products/${id}?businessId=${encodeURIComponent(businessId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getInventory: (businessId: string) =>
    request<{
      products: Product[];
      movements: { id: string; product_name: string; delta_qty: number; reason: string; created_at: string }[];
      reorderRecommendations: ReorderRecommendation[];
    }>(`/inventory?businessId=${encodeURIComponent(businessId)}`),
  adjustInventory: (businessId: string, productId: string, deltaQty: number, reason: string) =>
    request<{ ok: boolean; stockQty: number }>(`/inventory?businessId=${encodeURIComponent(businessId)}`, {
      method: 'POST',
      body: JSON.stringify({ productId, deltaQty, reason }),
    }),

  // Customers & Credit
  getCustomers: (businessId: string) =>
    request<{ customers: Customer[] }>(`/customers?businessId=${encodeURIComponent(businessId)}`),
  createCustomer: (businessId: string, payload: Partial<Customer>) =>
    request<{ customer: Customer }>(`/customers?businessId=${encodeURIComponent(businessId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getCredit: (businessId: string) =>
    request<{ entries: CreditEntry[]; customers: Customer[] }>(`/credit?businessId=${encodeURIComponent(businessId)}`),
  addCredit: (businessId: string, payload: { customerId?: string; customerName?: string; amount: number; description?: string; dueDate?: string; idempotencyKey?: string }) =>
    request<{ entryId: string; customerName: string; newBalance: number; anomalyWarning?: string }>(`/credit?businessId=${encodeURIComponent(businessId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  recordCreditPayment: (businessId: string, customerOrCreditId: string, payload: { amount: number; paymentMethod: string; description?: string; idempotencyKey?: string }) =>
    request<{ entryId: string; customerName: string; newBalance: number }>(`/credit/${customerOrCreditId}/payment?businessId=${encodeURIComponent(businessId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Sales & Invoices
  getSales: (businessId: string) =>
    request<{ sales: Sale[] }>(`/sales?businessId=${encodeURIComponent(businessId)}`),
  createSale: (businessId: string, payload: Record<string, unknown>) =>
    request<{ sale: Sale; lowStockTriggered: string[]; duplicate?: boolean }>(`/sales?businessId=${encodeURIComponent(businessId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getInvoices: (businessId: string) =>
    request<{ invoices: { id: string; sale_id: string; invoice_no: string; customer_name: string; customer_phone: string; subtotal: number; tax_amount: number; total_amount: number; issued_at: string }[] }>(`/invoices?businessId=${encodeURIComponent(businessId)}`),

  // Expenses & Suppliers
  getExpenses: (businessId: string) =>
    request<{ expenses: Expense[] }>(`/expenses?businessId=${encodeURIComponent(businessId)}`),
  createExpense: (businessId: string, payload: Record<string, unknown>) =>
    request<{ id: string; ok: boolean }>(`/expenses?businessId=${encodeURIComponent(businessId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getSuppliers: (businessId: string) =>
    request<{ suppliers: Supplier[]; purchaseOrders: PurchaseOrder[] }>(`/suppliers?businessId=${encodeURIComponent(businessId)}`),
  createSupplier: (businessId: string, payload: Partial<Supplier>) =>
    request<{ id: string; ok: boolean }>(`/suppliers?businessId=${encodeURIComponent(businessId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createPurchaseOrder: (businessId: string, payload: { supplierId: string; items: { productId?: string; name: string; quantity: number; unitCost: number }[]; whatsappDraft: string }) =>
    request<{ id: string; totalAmount: number }>(`/purchase-orders?businessId=${encodeURIComponent(businessId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePurchaseOrderStatus: (businessId: string, poId: string, status: string) =>
    request<{ ok: boolean }>(`/purchase-orders/${poId}?businessId=${encodeURIComponent(businessId)}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),

  // Voice & Agents
  sendVoiceCommand: (businessId: string, transcript: string, language: LanguageCode) =>
    request<OrchestratorResponse>(`/voice/command?businessId=${encodeURIComponent(businessId)}`, {
      method: 'POST',
      body: JSON.stringify({ transcript, language }),
    }),
  confirmAgentAction: (businessId: string, payload: { workflowId: string; actionType: string; payload: Record<string, unknown> }) =>
    request<{ message: string; result: Record<string, unknown>; undoToken?: { entityType: string; entityId: string } }>(`/agents/confirm?businessId=${encodeURIComponent(businessId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  undoAgentAction: (businessId: string, entityType: string, entityId: string) =>
    request<{ ok: boolean; message: string }>(`/agents/undo?businessId=${encodeURIComponent(businessId)}`, {
      method: 'POST',
      body: JSON.stringify({ entityType, entityId }),
    }),
  getAgentStatus: (businessId: string) =>
    request<{
      aiConfigured: boolean;
      aiMode: 'gemini' | 'deterministic';
      model: string;
      agents: (AgentDefinition & {
        runCount?: number;
        lastAction?: string | null;
        lastOutput?: string | null;
        lastDurationMs?: number | null;
        lastRunAt?: string | null;
      })[];
      activities: AgentActivity[];
    }>(`/agents/status?businessId=${encodeURIComponent(businessId)}`),
  runSingleAgent: (businessId: string, agentId: string, language: LanguageCode, prompt?: string) =>
    request<{
      agentId: string;
      agentName: string;
      aiMode: 'gemini' | 'deterministic';
      action: string;
      summary: string;
      spokenText: string;
      durationMs: number;
      data: Record<string, unknown>;
      orchestratorResponse?: OrchestratorResponse;
    }>(`/agents/run-agent?businessId=${encodeURIComponent(businessId)}`, {
      method: 'POST',
      body: JSON.stringify({ agentId, language, prompt }),
    }),
  runAllAgents: (businessId: string, language: LanguageCode) =>
    request<{
      workflowId: string;
      aiMode: 'gemini' | 'deterministic';
      totalDurationMs: number;
      results: {
        agentId: string;
        agentName: string;
        action: string;
        summary: string;
        spokenText: string;
        durationMs: number;
        data: Record<string, unknown>;
      }[];
    }>(`/agents/run-all?businessId=${encodeURIComponent(businessId)}`, {
      method: 'POST',
      body: JSON.stringify({ language }),
    }),

  // Notifications, Audit, Offline Sync
  getNotifications: (businessId: string) =>
    request<{ notifications: NotificationItem[] }>(`/notifications?businessId=${encodeURIComponent(businessId)}`),
  markNotificationsRead: (businessId: string) =>
    request<{ ok: boolean }>(`/notifications/read-all?businessId=${encodeURIComponent(businessId)}`, { method: 'POST' }),
  getAuditLogs: (businessId: string) =>
    request<{ logs: AuditLog[] }>(`/audit-logs?businessId=${encodeURIComponent(businessId)}`),
  syncOfflineQueue: (businessId: string, transactions: unknown[]) =>
    request<{ synced: string[]; skippedDuplicates: string[]; errors: { clientTxId: string; error: string }[] }>(`/sync?businessId=${encodeURIComponent(businessId)}`, {
      method: 'POST',
      body: JSON.stringify({ transactions }),
    }),

  // Restaurant & Boutique
  getRestaurantOverview: (businessId: string) =>
    request<{ tables: RestaurantTable[]; orders: RestaurantOrder[] }>(`/restaurant/overview?businessId=${encodeURIComponent(businessId)}`),
  createRestaurantOrder: (businessId: string, tableNumber: number, items: { productId?: string; name: string; quantity: number; price: number }[]) =>
    request<{ id: string; totalAmount: number }>(`/restaurant/orders?businessId=${encodeURIComponent(businessId)}`, {
      method: 'POST',
      body: JSON.stringify({ tableNumber, items }),
    }),
  updateRestaurantOrder: (businessId: string, orderId: string, payload: { kitchenStatus?: string; paymentStatus?: string }) =>
    request<{ ok: boolean }>(`/restaurant/orders/${orderId}?businessId=${encodeURIComponent(businessId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getBoutiqueVariants: (businessId: string) =>
    request<{ variants: BoutiqueVariant[] }>(`/boutique/variants?businessId=${encodeURIComponent(businessId)}`),
  createBoutiqueVariant: (businessId: string, payload: Partial<BoutiqueVariant>) =>
    request<{ id: string; ok: boolean }>(`/boutique/variants?businessId=${encodeURIComponent(businessId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateBoutiqueVariant: (businessId: string, id: string, payload: Partial<BoutiqueVariant>) =>
    request<{ ok: boolean }>(`/boutique/variants/${id}?businessId=${encodeURIComponent(businessId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Customer Feedback & UPI Scanner
  getFeedback: (businessId: string) =>
    request<{
      feedback: CustomerFeedback[];
      stats: {
        avgRating: number;
        totalCount: number;
        positiveCount: number;
        neutralCount: number;
        negativeCount: number;
        openCount: number;
      };
    }>(`/feedback?businessId=${encodeURIComponent(businessId)}`),
  createFeedback: (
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
  ) =>
    request<{ feedback: CustomerFeedback }>(`/feedback?businessId=${encodeURIComponent(businessId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateFeedbackStatus: (businessId: string, id: string, status: 'open' | 'resolved') =>
    request<{ ok: boolean; status: 'open' | 'resolved' }>(
      `/feedback/${id}?businessId=${encodeURIComponent(businessId)}`,
      {
        method: 'PUT',
        body: JSON.stringify({ status }),
      },
    ),
  markUpiPaid: (
    businessId: string,
    payload: {
      mode: 'sale' | 'repayment';
      amount: number;
      customerId?: string | null;
      customerName?: string;
      note?: string;
      upiRef?: string;
    },
  ) =>
    request<{ mode: string; message: string; sale?: Sale; result?: Record<string, unknown> }>(
      `/upi/mark-paid?businessId=${encodeURIComponent(businessId)}`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
};

export const api: typeof serverApi = isStaticPagesMode() ? (staticBrowserApi as unknown as typeof serverApi) : serverApi;

