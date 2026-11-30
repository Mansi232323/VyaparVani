import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeInventoryValue,
  computeReorderRecommendations,
  generateDuplicateFingerprint,
  validateCreditTransaction,
  validateSaleInput,
} from '../src/utils/businessRules';
import type { Product } from '../src/types/index';

test('validateSaleInput accepts valid split payments matching total', () => {
  const result = validateSaleInput(
    [
      { productId: 'p1', productName: 'Amul Milk', quantity: 2, unitPrice: 32, lineTotal: 64 },
      { productId: 'p2', productName: 'Tata Salt', quantity: 1, unitPrice: 28, lineTotal: 28 },
    ],
    2,
    { cash: 50, upi: 40, card: 0, credit: 0 },
  );
  assert.equal(result.valid, true);
  assert.equal(result.subtotal, 92);
  assert.equal(result.totalAmount, 90);
  assert.equal(result.paymentStatus, 'paid');
});

test('validateSaleInput rejects mismatched split payment totals and negative values', () => {
  const mismatched = validateSaleInput(
    [{ productId: 'p1', productName: 'Atta', quantity: 1, unitPrice: 320, lineTotal: 320 }],
    0,
    { cash: 100, upi: 100, card: 0, credit: 0 },
  );
  assert.equal(mismatched.valid, false);

  const negative = validateSaleInput(
    [{ productId: 'p1', productName: 'Atta', quantity: 1, unitPrice: 320, lineTotal: 320 }],
    0,
    { cash: -50, upi: 370, card: 0, credit: 0 },
  );
  assert.equal(negative.valid, false);
});

test('validateCreditTransaction computes credit and partial repayment accurately', () => {
  const given = validateCreditTransaction(500, 'credit_given', 750, 5000, 400);
  assert.equal(given.valid, true);
  assert.equal(given.newBalance, 1250);
  assert.equal(given.anomalyWarning, undefined);

  const repay = validateCreditTransaction(300, 'payment_received', 1250);
  assert.equal(repay.valid, true);
  assert.equal(repay.newBalance, 950);

  const rejectZero = validateCreditTransaction(0, 'credit_given', 100);
  assert.equal(rejectZero.valid, false);
});

test('computeReorderRecommendations and computeInventoryValue detect low stock', () => {
  const products: Product[] = [
    {
      id: 'p1',
      businessId: 'b1',
      sku: 'SKU1',
      name: 'Amul Milk',
      category: 'Dairy',
      unit: 'packet',
      costPrice: 28,
      sellingPrice: 32,
      taxRate: 0,
      stockQty: 6,
      minStockLevel: 15,
      isActive: true,
      updatedAt: '2026-11-29',
    },
    {
      id: 'p2',
      businessId: 'b1',
      sku: 'SKU2',
      name: 'Tata Salt',
      category: 'Staples',
      unit: 'packet',
      costPrice: 22,
      sellingPrice: 28,
      taxRate: 0,
      stockQty: 60,
      minStockLevel: 10,
      isActive: true,
      updatedAt: '2026-11-29',
    },
  ];
  const val = computeInventoryValue(products);
  assert.equal(val.lowStockCount, 1);
  assert.equal(val.totalCostValue, 6 * 28 + 60 * 22);

  const recs = computeReorderRecommendations(products, { p1: 70, p2: 14 }, 14);
  assert.equal(recs.length, 1);
  assert.equal(recs[0].productId, 'p1');
  assert.equal(recs[0].urgency, 'critical');
  assert.ok(recs[0].suggestedOrderQty >= 30);
});

test('generateDuplicateFingerprint yields identical key inside window', () => {
  const k1 = generateDuplicateFingerprint('b1', 'credit', 'Ramesh', 500, 120000, 60000);
  const k2 = generateDuplicateFingerprint('b1', 'credit', 'ramesh ', 500, 150000, 60000);
  assert.equal(k1, k2);
});
