import React, { useCallback, useEffect, useState } from 'react';
import { Download, Volume2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageVoiceTextBar } from '../components/PageVoiceTextBar';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { formatINR } from '../utils/businessRules';
import { useVoiceEngine } from '../voice/useVoiceEngine';
import type { CreditEntry, Expense, Product, Sale } from '../types/index';

export function ReportsPage() {
  const { activeBusiness, language, dataVersion } = useApp();
  const { speak } = useVoiceEngine(language);
  const [tab, setTab] = useState<'sales' | 'credit' | 'inventory' | 'expenses'>('sales');
  const [sales, setSales] = useState<Sale[]>([]);
  const [credit, setCredit] = useState<CreditEntry[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  const load = useCallback(async () => {
    if (!activeBusiness?.id) return;
    const [sRes, cRes, pRes, eRes] = await Promise.all([
      api.getSales(activeBusiness.id),
      api.getCredit(activeBusiness.id),
      api.getProducts(activeBusiness.id),
      api.getExpenses(activeBusiness.id),
    ]);
    setSales(sRes.sales);
    setCredit(cRes.entries);
    setProducts(pRes.products);
    setExpenses(eRes.expenses);
  }, [activeBusiness?.id]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const getTabSummary = (targetTab: typeof tab) => {
    if (targetTab === 'sales') {
      const tot = sales.reduce((s, x) => s + x.totalAmount, 0);
      return `Sales report shows ${sales.length} invoices totaling ${formatINR(tot)}.`;
    }
    if (targetTab === 'credit') {
      const tot = credit.reduce((s, x) => s + x.amount, 0);
      return `Credit ledger report shows ${credit.length} entries totaling ${formatINR(tot)}.`;
    }
    if (targetTab === 'inventory') {
      return `Inventory report tracks ${products.length} active SKUs.`;
    }
    const totExp = expenses.reduce((s, x) => s + x.amount, 0);
    return `Expenses report shows ${expenses.length} entries totaling ${formatINR(totExp)}.`;
  };

  const handleLocalCommand = async (text: string) => {
    const lower = text.toLowerCase();
    const tabMatch = lower.match(/\b(sales|credit|udhaar|inventory|stock|expenses|kharcha)\b/i);
    if (tabMatch && /\b(show|open|switch|dikhao|report|tab)\b/i.test(lower)) {
      const word = tabMatch[1].toLowerCase();
      const nextTab: typeof tab =
        word === 'credit' || word === 'udhaar'
          ? 'credit'
          : word === 'inventory' || word === 'stock'
          ? 'inventory'
          : word === 'expenses' || word === 'kharcha'
          ? 'expenses'
          : 'sales';
      setTab(nextTab);
      return {
        handled: true,
        message: `Switched to ${nextTab.toUpperCase()} Report. ${getTabSummary(nextTab)}`,
      };
    }
    return null;
  };

  return (
    <AppShell title="Business Intelligence Reports">
      <div className="space-y-6">
        <PageVoiceTextBar
          title="Business Reports"
          placeholder="Speak or type e.g. 'Show expenses report', 'Show credit report', or 'Aaj ki total sales kitni hui?'"
          quickPrompts={[
            'Show expenses report',
            'Show credit report',
            'Show inventory report',
            'Aaj ki total sales kitni hui?',
          ]}
          extraActions={
            <button
              type="button"
              onClick={() => speak(getTabSummary(tab))}
              className="inline-flex items-center gap-1 rounded-lg border border-[#242847] bg-[#171A30] px-2.5 py-1 text-[11px] font-medium text-[#A78BFA] hover:text-white whitespace-nowrap shrink-0"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Hear Report Summary
            </button>
          }
          onLocalCommand={handleLocalCommand}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 rounded-lg border border-[#242847] bg-[#12152B] p-1">
            {(['sales', 'credit', 'inventory', 'expenses'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize ${
                  tab === t ? 'bg-[#8157FF] text-white' : 'text-[#9296AD] hover:text-white'
                }`}
              >
                {t} Report
              </button>
            ))}
          </div>

          {activeBusiness && (
            <a
              href={`/api/reports/export?businessId=${encodeURIComponent(activeBusiness.id)}&type=${tab}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#8157FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E44F2]"
            >
              <Download className="h-3.5 w-3.5" />
              Export {tab.toUpperCase()} CSV
            </a>
          )}
        </div>

        <div className="rounded-xl border border-[#242847] bg-[#12152B] p-5 overflow-x-auto">
          {tab === 'sales' && (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#202442] text-[#9296AD]">
                  <th className="py-2 font-medium">Invoice</th>
                  <th className="py-2 font-medium">Date</th>
                  <th className="py-2 font-medium">Customer</th>
                  <th className="py-2 text-right font-medium">Cash</th>
                  <th className="py-2 text-right font-medium">UPI</th>
                  <th className="py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202442]">
                {sales.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 font-mono text-white">{s.invoiceNo}</td>
                    <td className="py-2.5 font-mono text-[#9296AD]">{s.createdAt.slice(0, 10)}</td>
                    <td className="py-2.5 text-white">{s.customerName}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{formatINR(s.payments.cash)}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{formatINR(s.payments.upi)}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-[#32C997]">
                      {formatINR(s.totalAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'credit' && (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#202442] text-[#9296AD]">
                  <th className="py-2 font-medium">Date</th>
                  <th className="py-2 font-medium">Customer</th>
                  <th className="py-2 font-medium">Type</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                  <th className="py-2 text-right font-medium">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202442]">
                {credit.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 font-mono text-[#9296AD]">{c.createdAt.slice(0, 10)}</td>
                    <td className="py-2.5 text-white">{c.customerName}</td>
                    <td className="py-2.5 text-[#A78BFA]">{c.entryType}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{formatINR(c.amount)}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-[#F3B64A]">
                      {formatINR(c.balanceAfter)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'inventory' && (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#202442] text-[#9296AD]">
                  <th className="py-2 font-medium">SKU</th>
                  <th className="py-2 font-medium">Product</th>
                  <th className="py-2 font-medium">Category</th>
                  <th className="py-2 text-right font-medium">Cost</th>
                  <th className="py-2 text-right font-medium">Selling</th>
                  <th className="py-2 text-right font-medium">Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202442]">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 font-mono text-[#9296AD]">{p.sku}</td>
                    <td className="py-2.5 text-white">{p.name}</td>
                    <td className="py-2.5 text-[#9296AD]">{p.category}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{formatINR(p.costPrice)}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{formatINR(p.sellingPrice)}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-white">
                      {p.stockQty} {p.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'expenses' && (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#202442] text-[#9296AD]">
                  <th className="py-2 font-medium">Date</th>
                  <th className="py-2 font-medium">Category</th>
                  <th className="py-2 font-medium">Description</th>
                  <th className="py-2 font-medium">Method</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202442]">
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2.5 font-mono text-[#9296AD]">{e.expenseDate}</td>
                    <td className="py-2.5 text-[#A78BFA]">{e.category}</td>
                    <td className="py-2.5 text-white">{e.description}</td>
                    <td className="py-2.5 uppercase text-[#9296AD]">{e.paymentMethod}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-[#F06C7A]">
                      {formatINR(e.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AppShell>
  );
}
