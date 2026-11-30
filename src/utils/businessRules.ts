import type {
  PaymentSplit,
  Product,
  ReorderRecommendation,
  SaleItem,
} from '../types/index';

export interface SaleValidationResult {
  valid: boolean;
  error?: string;
  subtotal: number;
  discount: number;
  taxAmount: number;
  totalAmount: number;
  paymentStatus: 'paid' | 'partial' | 'credit';
}

export function validateSaleInput(
  items: SaleItem[],
  discount: number,
  payments: PaymentSplit,
  taxRatePercent = 0,
): SaleValidationResult {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      valid: false,
      error: 'At least one item is required to record a sale.',
      subtotal: 0,
      discount: 0,
      taxAmount: 0,
      totalAmount: 0,
      paymentStatus: 'paid',
    };
  }

  let subtotal = 0;
  for (const item of items) {
    if (!item.productName || item.productName.trim().length === 0) {
      return {
        valid: false,
        error: 'Each item must have a valid product name.',
        subtotal: 0,
        discount: 0,
        taxAmount: 0,
        totalAmount: 0,
        paymentStatus: 'paid',
      };
    }
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
      return {
        valid: false,
        error: `Invalid quantity for "${item.productName}". Quantity must be greater than zero.`,
        subtotal: 0,
        discount: 0,
        taxAmount: 0,
        totalAmount: 0,
        paymentStatus: 'paid',
      };
    }
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      return {
        valid: false,
        error: `Invalid unit price for "${item.productName}".`,
        subtotal: 0,
        discount: 0,
        taxAmount: 0,
        totalAmount: 0,
        paymentStatus: 'paid',
      };
    }
    subtotal += item.quantity * item.unitPrice;
  }

  subtotal = roundCurrency(subtotal);
  const safeDiscount = Number.isFinite(discount) ? roundCurrency(discount) : 0;

  if (safeDiscount < 0) {
    return {
      valid: false,
      error: 'Discount cannot be negative.',
      subtotal,
      discount: safeDiscount,
      taxAmount: 0,
      totalAmount: 0,
      paymentStatus: 'paid',
    };
  }

  if (safeDiscount > subtotal) {
    return {
      valid: false,
      error: 'Discount cannot exceed the subtotal.',
      subtotal,
      discount: safeDiscount,
      taxAmount: 0,
      totalAmount: 0,
      paymentStatus: 'paid',
    };
  }

  const taxableBase = Math.max(0, subtotal - safeDiscount);
  const safeTaxRate = Number.isFinite(taxRatePercent) && taxRatePercent > 0 ? taxRatePercent : 0;
  const taxAmount = roundCurrency((taxableBase * safeTaxRate) / 100);
  const totalAmount = roundCurrency(taxableBase + taxAmount);

  const cash = Number(payments.cash || 0);
  const upi = Number(payments.upi || 0);
  const card = Number(payments.card || 0);
  const credit = Number(payments.credit || 0);

  if (cash < 0 || upi < 0 || card < 0 || credit < 0) {
    return {
      valid: false,
      error: 'Payment amounts cannot be negative.',
      subtotal,
      discount: safeDiscount,
      taxAmount,
      totalAmount,
      paymentStatus: 'paid',
    };
  }

  const paymentSum = roundCurrency(cash + upi + card + credit);
  if (Math.abs(paymentSum - totalAmount) > 0.05) {
    return {
      valid: false,
      error: `Split payment sum (₹${paymentSum.toFixed(2)}) must match total amount (₹${totalAmount.toFixed(2)}).`,
      subtotal,
      discount: safeDiscount,
      taxAmount,
      totalAmount,
      paymentStatus: 'paid',
    };
  }

  const settled = roundCurrency(cash + upi + card);
  let paymentStatus: 'paid' | 'partial' | 'credit' = 'paid';
  if (credit > 0 && settled === 0) {
    paymentStatus = 'credit';
  } else if (credit > 0 && settled > 0) {
    paymentStatus = 'partial';
  }

  return {
    valid: true,
    subtotal,
    discount: safeDiscount,
    taxAmount,
    totalAmount,
    paymentStatus,
  };
}

export interface CreditValidationResult {
  valid: boolean;
  error?: string;
  newBalance: number;
  anomalyWarning?: string;
}

export function validateCreditTransaction(
  amount: number,
  entryType: 'credit_given' | 'payment_received',
  currentBalance: number,
  creditLimit = 10000,
  historicalAverage = 500,
): CreditValidationResult {
  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      valid: false,
      error: 'Transaction amount must be greater than zero.',
      newBalance: currentBalance,
    };
  }

  const safeAmount = roundCurrency(amount);
  let newBalance = currentBalance;
  let anomalyWarning: string | undefined;

  if (entryType === 'credit_given') {
    newBalance = roundCurrency(currentBalance + safeAmount);
    if (creditLimit > 0 && newBalance > creditLimit) {
      anomalyWarning = `New balance (₹${newBalance}) exceeds customer credit limit (₹${creditLimit}).`;
    } else if (historicalAverage > 0 && safeAmount > historicalAverage * 3) {
      anomalyWarning = `Unusually large credit entry (₹${safeAmount} vs typical ₹${historicalAverage}).`;
    }
  } else {
    if (safeAmount > currentBalance + 0.01 && currentBalance > 0) {
      // Allow advance repayment but flag clearly; reject negative balances by clamping to 0 or warning
      anomalyWarning = `Payment ₹${safeAmount} exceeds current udhaar ₹${currentBalance}; remaining balance cleared to ₹0.`;
    }
    newBalance = Math.max(0, roundCurrency(currentBalance - safeAmount));
  }

  return {
    valid: true,
    newBalance,
    anomalyWarning,
  };
}

export function computeInventoryValue(products: Product[]): {
  totalCostValue: number;
  totalRetailValue: number;
  lowStockCount: number;
} {
  let totalCostValue = 0;
  let totalRetailValue = 0;
  let lowStockCount = 0;

  for (const p of products) {
    if (!p.isActive) continue;
    const qty = Math.max(0, p.stockQty);
    totalCostValue += qty * p.costPrice;
    totalRetailValue += qty * p.sellingPrice;
    if (p.stockQty <= p.minStockLevel) {
      lowStockCount += 1;
    }
  }

  return {
    totalCostValue: roundCurrency(totalCostValue),
    totalRetailValue: roundCurrency(totalRetailValue),
    lowStockCount,
  };
}

export function computeReorderRecommendations(
  products: Product[],
  salesByProductId: Record<string, number>,
  lookbackDays = 14,
): ReorderRecommendation[] {
  const safeDays = Math.max(1, lookbackDays);
  const recommendations: ReorderRecommendation[] = [];

  for (const p of products) {
    if (!p.isActive) continue;
    const soldQty = Math.max(0, salesByProductId[p.id] || 0);
    const dailyVelocity = Number((soldQty / safeDays).toFixed(2));
    const effectiveVelocity = dailyVelocity > 0 ? dailyVelocity : Math.max(0.5, p.minStockLevel / 7);
    const daysRemaining = Number((p.stockQty / effectiveVelocity).toFixed(1));

    let urgency: 'critical' | 'high' | 'normal' = 'normal';
    if (p.stockQty <= p.minStockLevel) {
      urgency = 'critical';
    } else if (daysRemaining < 5 || p.stockQty <= p.minStockLevel * 1.5) {
      urgency = 'high';
    }

    if (urgency === 'critical' || urgency === 'high') {
      const targetStock = Math.max(p.minStockLevel * 3, Math.ceil(effectiveVelocity * 14));
      const suggestedOrderQty = Math.max(1, Math.ceil(targetStock - p.stockQty));
      recommendations.push({
        productId: p.id,
        productName: p.name,
        category: p.category,
        unit: p.unit,
        currentStock: p.stockQty,
        minStockLevel: p.minStockLevel,
        dailyVelocity,
        daysRemaining,
        urgency,
        suggestedOrderQty,
        estimatedCost: roundCurrency(suggestedOrderQty * p.costPrice),
      });
    }
  }

  return recommendations.sort((a, b) => {
    const rank = { critical: 0, high: 1, normal: 2 };
    if (rank[a.urgency] !== rank[b.urgency]) {
      return rank[a.urgency] - rank[b.urgency];
    }
    return a.daysRemaining - b.daysRemaining;
  });
}

export function generateDuplicateFingerprint(
  businessId: string,
  actionType: string,
  entityKey: string,
  amount: number,
  timestampMs = Date.now(),
  windowMs = 60_000,
): string {
  const bucket = Math.floor(timestampMs / windowMs);
  return `${businessId}:${actionType}:${entityKey.trim().toLowerCase()}:${roundCurrency(amount)}:${bucket}`;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: safe % 1 === 0 ? 0 : 2,
  }).format(safe);
}
