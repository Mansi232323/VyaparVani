import React, { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { FileText, Plus, QrCode, Trash2, X } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { InvoiceModal } from '../components/InvoiceModal';
import { PageVoiceTextBar } from '../components/PageVoiceTextBar';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { formatINR, roundCurrency, validateSaleInput } from '../utils/businessRules';
import { buildUpiPayUri } from '../utils/upiUtils';
import type { Customer, Product, Sale, SaleItem } from '../types/index';

export function SalesPage() {
  const {
    activeBusiness,
    dataVersion,
    bumpDataVersion,
    isOffline,
    enqueueOfflineTransaction,
  } = useApp();

  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [search, setSearch] = useState('');
  const [selectedSaleForInvoice, setSelectedSaleForInvoice] = useState<Sale | null>(null);

  // Builder state
  const [customerId, setCustomerId] = useState('');
  const [items, setItems] = useState<SaleItem[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [discount, setDiscount] = useState('0');
  const [taxRate, setTaxRate] = useState('0');
  const [cashAmt, setCashAmt] = useState('0');
  const [upiAmt, setUpiAmt] = useState('0');
  const [cardAmt, setCardAmt] = useState('0');
  const [creditAmt, setCreditAmt] = useState('0');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [upiModalOpen, setUpiModalOpen] = useState(false);
  const [saleQrUrl, setSaleQrUrl] = useState('');

  const load = useCallback(async () => {
    if (!activeBusiness?.id) return;
    try {
      const [prodRes, custRes, saleRes] = await Promise.all([
        api.getProducts(activeBusiness.id),
        api.getCustomers(activeBusiness.id),
        api.getSales(activeBusiness.id),
      ]);
      setProducts(prodRes.products);
      setCustomers(custRes.customers);
      setSales(saleRes.sales);
      if (!selectedProductId && prodRes.products.length > 0) {
        setSelectedProductId(prodRes.products[0].id);
      }
      setTaxRate(String(activeBusiness.taxRate || 0));
    } catch {
      // ignore if offline
    }
  }, [activeBusiness?.id, activeBusiness?.taxRate, selectedProductId]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const subtotal = useMemo(
    () => roundCurrency(items.reduce((s, it) => s + it.quantity * it.unitPrice, 0)),
    [items],
  );
  const discNum = Math.max(0, Number(discount || 0));
  const taxNum = Math.max(0, Number(taxRate || 0));
  const taxable = Math.max(0, subtotal - discNum);
  const taxAmount = roundCurrency((taxable * taxNum) / 100);
  const grandTotal = roundCurrency(taxable + taxAmount);

  const upiCollectAmount = Number(upiAmt || 0) > 0 ? Number(upiAmt) : grandTotal;
  const saleUpiUri = useMemo(
    () =>
      buildUpiPayUri({
        upiId: activeBusiness?.upiId || 'sharmakirna@okaxis',
        payeeName: activeBusiness?.name || 'VyaparVani Store',
        amount: upiCollectAmount > 0 ? upiCollectAmount : undefined,
        note: 'POS Bill UPI Payment',
      }),
    [activeBusiness?.upiId, activeBusiness?.name, upiCollectAmount],
  );

  useEffect(() => {
    if (!upiModalOpen) return;
    QRCode.toDataURL(saleUpiUri, { width: 220, margin: 2, color: { dark: '#090B18', light: '#FFFFFF' } })
      .then((u) => setSaleQrUrl(u))
      .catch(() => setSaleQrUrl(''));
  }, [upiModalOpen, saleUpiUri]);

  const addItemToCart = () => {
    const prod = products.find((p) => p.id === selectedProductId);
    const qty = Number(itemQty);
    if (!prod || !Number.isFinite(qty) || qty <= 0) return;

    setItems((prev) => {
      const existingIdx = prev.findIndex((i) => i.productId === prod.id);
      let next: SaleItem[];
      if (existingIdx >= 0) {
        next = prev.map((it, idx) =>
          idx === existingIdx
            ? {
                ...it,
                quantity: it.quantity + qty,
                lineTotal: roundCurrency((it.quantity + qty) * it.unitPrice),
              }
            : it,
        );
      } else {
        next = [
          ...prev,
          {
            productId: prod.id,
            productName: prod.name,
            quantity: qty,
            unitPrice: prod.sellingPrice,
            lineTotal: roundCurrency(qty * prod.sellingPrice),
          },
        ];
      }
      const nextSub = next.reduce((s, it) => s + it.lineTotal, 0);
      const nextTax = roundCurrency((Math.max(0, nextSub - discNum) * taxNum) / 100);
      const nextTotal = roundCurrency(Math.max(0, nextSub - discNum) + nextTax);
      setCashAmt(String(nextTotal));
      setUpiAmt('0');
      setCardAmt('0');
      setCreditAmt('0');
      return next;
    });
    setItemQty('1');
  };

  const applyQuickMethod = (method: 'cash' | 'upi' | 'card' | 'credit') => {
    setCashAmt(method === 'cash' ? String(grandTotal) : '0');
    setUpiAmt(method === 'upi' ? String(grandTotal) : '0');
    setCardAmt(method === 'card' ? String(grandTotal) : '0');
    setCreditAmt(method === 'credit' ? String(grandTotal) : '0');
  };

  const handleRecordSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness) return;
    setFeedback(null);

    const payments = {
      cash: Number(cashAmt || 0),
      upi: Number(upiAmt || 0),
      card: Number(cardAmt || 0),
      credit: Number(creditAmt || 0),
    };

    const validation = validateSaleInput(items, discNum, payments, taxNum);
    if (!validation.valid) {
      setFeedback({ type: 'err', text: validation.error || 'Invalid sale details.' });
      return;
    }

    if (payments.credit > 0 && !customerId) {
      setFeedback({ type: 'err', text: 'Please select a customer when putting part of the bill on Udhaar.' });
      return;
    }

    const body = {
      customerId: customerId || null,
      items,
      discount: discNum,
      taxRate: taxNum,
      payments,
      notes,
    };

    if (isOffline) {
      enqueueOfflineTransaction({
        businessId: activeBusiness.id,
        kind: 'sale',
        label: `Sale (${items.length} items)`,
        amount: grandTotal,
        endpoint: `/sales?businessId=${activeBusiness.id}`,
        method: 'POST',
        body,
      });
      setItems([]);
      setCashAmt('0');
      setUpiAmt('0');
      setCardAmt('0');
      setCreditAmt('0');
      setFeedback({
        type: 'ok',
        text: `Offline mode: Sale of ${formatINR(grandTotal)} queued safely for sync.`,
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createSale(activeBusiness.id, body);
      setItems([]);
      setDiscount('0');
      setCashAmt('0');
      setUpiAmt('0');
      setCardAmt('0');
      setCreditAmt('0');
      setNotes('');
      setSelectedSaleForInvoice(res.sale);
      setFeedback({
        type: 'ok',
        text: `Saved Invoice ${res.sale.invoiceNo} (${formatINR(res.sale.totalAmount)}).${
          res.lowStockTriggered.length > 0 ? ` Low stock alert: ${res.lowStockTriggered.join(', ')}` : ''
        }`,
      });
      bumpDataVersion();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to record sale.' });
    } finally {
      setSubmitting(false);
    }
  };

  const filteredSales = sales.filter(
    (s) =>
      !search.trim() ||
      s.invoiceNo.toLowerCase().includes(search.toLowerCase()) ||
      (s.customerName || '').toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <AppShell title="Smart Sales & Split Billing" onSearchChange={setSearch} searchValue={search}>
      <div className="space-y-6">
        <PageVoiceTextBar
          title="Sales & Billing"
          placeholder="Speak or type e.g. '2 Amul Milk cash sale 140 rupaye' or 'Aaj ki total sales kitni hui?'"
          quickPrompts={[
            '2 Amul Milk cash sale 140 rupaye',
            'Priya ke liye 500 rupaye UPI sale bill banao',
            'Aaj ki total sales kitni hui?',
          ]}
          onConfirmed={(outcome) => {
            if (outcome.result?.sale) {
              setSelectedSaleForInvoice(outcome.result.sale as Sale);
            }
            setFeedback({ type: 'ok', text: outcome.message });
          }}
        />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* New Sale Builder */}
        <div className="lg:col-span-5 rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white">Create New Bill</h2>

          {feedback && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs ${
                feedback.type === 'ok'
                  ? 'border-[#32C997]/40 bg-[#32C997]/10 text-[#32C997]'
                  : 'border-[#F06C7A]/40 bg-[#F06C7A]/10 text-[#F06C7A]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="space-y-3">
            <div>
              <label htmlFor="sale-customer" className="block text-xs text-[#9296AD] mb-1">
                Customer (Optional for Cash/UPI, Required for Udhaar)
              </label>
              <select
                id="sale-customer"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white focus:border-[#8157FF] focus:outline-none"
              >
                <option value="">Walk-in Customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (Balance: {formatINR(c.outstandingBalance)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-12 gap-2 items-end">
              <div className="col-span-7">
                <label htmlFor="sale-prod" className="block text-xs text-[#9296AD] mb-1">
                  Product
                </label>
                <select
                  id="sale-prod"
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-2.5 py-2 text-xs text-white focus:border-[#8157FF] focus:outline-none"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatINR(p.sellingPrice)} · {p.stockQty} left)
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label htmlFor="sale-qty" className="block text-xs text-[#9296AD] mb-1">
                  Qty
                </label>
                <input
                  id="sale-qty"
                  type="number"
                  min={1}
                  value={itemQty}
                  onChange={(e) => setItemQty(e.target.value)}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-2.5 py-2 text-xs font-mono text-white focus:border-[#8157FF] focus:outline-none"
                />
              </div>
              <div className="col-span-3">
                <button
                  type="button"
                  onClick={addItemToCart}
                  className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-[#8157FF] px-2.5 py-2 text-xs font-semibold text-white hover:bg-[#6E44F2]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
            </div>
          </div>

          {/* Cart Items */}
          <div className="rounded-lg border border-[#202442] bg-[#090B18] p-3 space-y-2">
            {items.length === 0 ? (
              <p className="text-xs text-[#9296AD] text-center py-3">
                Add products above to build the invoice.
              </p>
            ) : (
              items.map((it, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs">
                  <div className="min-w-0">
                    <p className="text-white truncate">{it.productName}</p>
                    <p className="text-[#9296AD] font-mono tabular-nums">
                      {it.quantity} × {formatINR(it.unitPrice)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono tabular-nums font-semibold text-white">
                      {formatINR(it.lineTotal)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Remove ${it.productName}`}
                      className="text-[#9296AD] hover:text-[#F06C7A]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleRecordSale} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="sale-disc" className="block text-xs text-[#9296AD] mb-1">
                  Discount (₹)
                </label>
                <input
                  id="sale-disc"
                  type="number"
                  min={0}
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-1.5 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label htmlFor="sale-tax" className="block text-xs text-[#9296AD] mb-1">
                  GST / Tax (%)
                </label>
                <input
                  id="sale-tax"
                  type="number"
                  min={0}
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-1.5 text-xs font-mono text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-between border-y border-[#202442] py-2.5 text-sm font-semibold">
              <span>Net Payable</span>
              <span className="font-mono text-lg text-[#32C997] tabular-nums">
                {formatINR(grandTotal)}
              </span>
            </div>

            {/* Split Payment Controls */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                <span className="text-xs font-medium text-[#A78BFA]">Split Payment Reconciliation</span>
                <div className="flex flex-wrap gap-1">
                  {(['cash', 'upi', 'card', 'credit'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => applyQuickMethod(m)}
                      className="rounded border border-[#242847] bg-[#171A30] px-2 py-0.5 text-[11px] uppercase text-[#9296AD] hover:text-white whitespace-nowrap"
                    >
                      100% {m}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={grandTotal <= 0}
                    onClick={() => {
                      applyQuickMethod('upi');
                      setUpiModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-[#32C997]/40 bg-[#32C997]/10 px-2 py-0.5 text-[11px] font-medium text-[#32C997] hover:bg-[#32C997]/20 disabled:opacity-40 whitespace-nowrap"
                  >
                    <QrCode className="h-3 w-3" />
                    UPI QR
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label htmlFor="pay-cash" className="block text-[11px] text-[#9296AD] mb-1">
                    Cash
                  </label>
                  <input
                    id="pay-cash"
                    type="number"
                    min={0}
                    step="0.01"
                    value={cashAmt}
                    onChange={(e) => setCashAmt(e.target.value)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-2 py-1.5 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label htmlFor="pay-upi" className="block text-[11px] text-[#9296AD] mb-1">
                    UPI
                  </label>
                  <input
                    id="pay-upi"
                    type="number"
                    min={0}
                    step="0.01"
                    value={upiAmt}
                    onChange={(e) => setUpiAmt(e.target.value)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-2 py-1.5 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label htmlFor="pay-card" className="block text-[11px] text-[#9296AD] mb-1">
                    Card
                  </label>
                  <input
                    id="pay-card"
                    type="number"
                    min={0}
                    step="0.01"
                    value={cardAmt}
                    onChange={(e) => setCardAmt(e.target.value)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-2 py-1.5 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label htmlFor="pay-credit" className="block text-[11px] text-[#9296AD] mb-1">
                    Udhaar
                  </label>
                  <input
                    id="pay-credit"
                    type="number"
                    min={0}
                    step="0.01"
                    value={creditAmt}
                    onChange={(e) => setCreditAmt(e.target.value)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-2 py-1.5 text-xs font-mono text-white"
                  />
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="sale-notes" className="block text-xs text-[#9296AD] mb-1">
                Bill Notes
              </label>
              <input
                id="sale-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note"
                className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-1.5 text-xs text-white"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || items.length === 0}
              className="w-full rounded-lg bg-[#8157FF] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#6E44F2] disabled:opacity-50"
            >
              {submitting ? 'Saving Bill...' : isOffline ? 'Queue Sale Offline' : 'Complete Sale & Generate Invoice'}
            </button>
          </form>
        </div>

        {/* Sales History Table */}
        <div className="lg:col-span-7 rounded-xl border border-[#242847] bg-[#12152B] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-white">Sales &amp; Split Payment History</h2>
            <span className="text-xs font-mono text-[#9296AD] tabular-nums">
              {filteredSales.length} bills
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#202442] text-[#9296AD]">
                  <th className="py-2 font-medium">Invoice</th>
                  <th className="py-2 font-medium">Customer</th>
                  <th className="py-2 font-medium">Split Breakdown</th>
                  <th className="py-2 text-right font-medium">Total</th>
                  <th className="py-2 text-right font-medium">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202442]">
                {filteredSales.map((s) => (
                  <tr key={s.id} className="hover:bg-[#171A30]/60">
                    <td className="py-2.5">
                      <p className="font-mono font-semibold text-white">{s.invoiceNo}</p>
                      <p className="text-[11px] text-[#9296AD]">
                        {new Date(s.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                      </p>
                    </td>
                    <td className="py-2.5 text-[#F5F5FA]">{s.customerName}</td>
                    <td className="py-2.5 text-[11px] text-[#9296AD] font-mono tabular-nums">
                      {[
                        s.payments.cash > 0 ? `Cash ${formatINR(s.payments.cash)}` : null,
                        s.payments.upi > 0 ? `UPI ${formatINR(s.payments.upi)}` : null,
                        s.payments.card > 0 ? `Card ${formatINR(s.payments.card)}` : null,
                        s.payments.credit > 0 ? `Udhaar ${formatINR(s.payments.credit)}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-white">
                      {formatINR(s.totalAmount)}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedSaleForInvoice(s)}
                        aria-label={`View invoice ${s.invoiceNo}`}
                        className="inline-flex items-center gap-1 rounded-md border border-[#242847] px-2.5 py-1 text-[11px] text-[#A78BFA] hover:border-[#8157FF] hover:text-white"
                      >
                        <FileText className="h-3 w-3" />
                        Invoice
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      </div>

      <InvoiceModal
        sale={selectedSaleForInvoice}
        business={activeBusiness}
        onClose={() => setSelectedSaleForInvoice(null)}
      />

      {upiModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bill UPI QR Code"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4 text-center">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Scan UPI QR to Pay</h3>
              <button
                type="button"
                onClick={() => setUpiModalOpen(false)}
                aria-label="Close UPI QR modal"
                className="rounded-lg p-1 text-[#9296AD] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {saleQrUrl && (
              <div className="mx-auto inline-block rounded-xl bg-white p-3">
                <img src={saleQrUrl} alt="Sale Bill UPI QR" className="h-48 w-48" />
              </div>
            )}
            <div className="space-y-1">
              <p className="font-display text-xl font-bold text-[#32C997] tabular-nums">
                {formatINR(upiCollectAmount)}
              </p>
              <p className="font-mono text-xs text-[#9296AD]">
                {activeBusiness?.upiId || 'sharmakirna@okaxis'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setUpiModalOpen(false)}
              className="w-full rounded-lg bg-[#8157FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E44F2]"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
