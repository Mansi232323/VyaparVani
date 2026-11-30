import React from 'react';
import { Mic, Volume2 } from 'lucide-react';
import { formatINR } from '../../utils/businessRules';
import type { DashboardSummary, Product, Sale } from '../../types/index';

interface SalesAgentWorkspaceProps {
  summary: DashboardSummary | null;
  products: Product[];
  sales: Sale[];
  onVoiceBillItem: (command: string) => void;
  onSpeak: (text: string) => void;
}

export function SalesAgentWorkspace({
  summary,
  products,
  sales,
  onVoiceBillItem,
  onSpeak,
}: SalesAgentWorkspaceProps) {
  const recentSales = sales.slice(0, 8);
  const quickProducts = products.slice(0, 6);

  const readSalesReport = () => {
    if (!summary) return;
    onSpeak(
      `Aaj ki total sales ${summary.todaySales} rupaye rahi across ${summary.todayTransactions} bills. Monthly revenue ${summary.monthlyRevenue} rupaye hai.`,
    );
  };

  return (
    <div className="space-y-6">
      {/* Live Cashier KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#23284A] bg-[#10142A] p-4">
          <p className="text-xs text-[#9296AD]">Today&apos;s Counter Sales</p>
          <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {formatINR(summary?.todaySales ?? 0)}
          </p>
          <p className="text-[11px] text-[#32C997] mt-1 tabular-nums">
            {summary?.todayTransactions ?? 0} invoices issued today
          </p>
        </div>

        <div className="rounded-xl border border-[#23284A] bg-[#10142A] p-4">
          <p className="text-xs text-[#9296AD]">Yesterday Comparison</p>
          <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {formatINR(summary?.yesterdaySales ?? 0)}
          </p>
          <button
            type="button"
            onClick={readSalesReport}
            className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#A78BFA] hover:text-white"
          >
            <Volume2 className="h-3 w-3" />
            <span>Speak Daily Sales Summary</span>
          </button>
        </div>

        <div className="rounded-xl border border-[#23284A] bg-[#10142A] p-4">
          <p className="text-xs text-[#9296AD]">Top Selling Item (30d)</p>
          <p className="mt-1 font-display text-lg font-bold text-white truncate">
            {summary?.topProducts[0]?.name || 'No sales yet'}
          </p>
          <p className="text-[11px] text-[#D6B46A] mt-1 tabular-nums">
            {summary?.topProducts[0]
              ? `${summary.topProducts[0].qty} units · ${formatINR(summary.topProducts[0].revenue)}`
              : 'Record a voice bill to rank items'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Quick Voice Billing Triggers by SKU */}
        <div className="xl:col-span-5 rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white">1-Tap Voice Bill Triggers</h3>
            <p className="text-xs text-[#9296AD]">
              Tap any SKU to stage an instant voice-prepared cash or UPI invoice for confirmation
            </p>
          </div>

          <div className="divide-y divide-[#202442]">
            {quickProducts.length === 0 ? (
              <p className="py-6 text-xs text-[#9296AD]">Add products in Inventory to enable quick voice billing.</p>
            ) : (
              quickProducts.map((p) => (
                <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{p.name}</p>
                    <p className="text-[11px] text-[#9296AD] tabular-nums">
                      {formatINR(p.sellingPrice)} / {p.unit} · {p.stockQty} in stock
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onVoiceBillItem(`1 ${p.name} UPI bill banao`)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#32C997]/40 bg-[#32C997]/10 px-2.5 py-1 text-[11px] font-semibold text-[#32C997] hover:bg-[#32C997] hover:text-[#090B18] whitespace-nowrap"
                    >
                      <Mic className="h-3 w-3" />
                      <span>UPI Bill</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onVoiceBillItem(`1 ${p.name} cash bill banao`)}
                      className="rounded-md border border-[#23284A] bg-[#090B18] px-2.5 py-1 text-[11px] font-medium text-[#9296AD] hover:text-white whitespace-nowrap"
                    >
                      Cash
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Counter Invoices & Split Reconciliation Table */}
        <div className="xl:col-span-7 rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">Recent Split-Payment Invoices</h3>
              <p className="text-xs text-[#9296AD]">Live Cash, UPI, Card, and Udhaar reconciliation</p>
            </div>
            <span className="text-xs font-mono text-[#9296AD] tabular-nums">{recentSales.length} shown</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#202442] text-left text-[#9296AD]">
                  <th className="py-2 pr-3 font-medium">Invoice</th>
                  <th className="py-2 pr-3 font-medium">Customer</th>
                  <th className="py-2 pr-3 font-medium">Split Breakdown</th>
                  <th className="py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202442]">
                {recentSales.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-[#9296AD]">
                      No invoices recorded yet. Speak a billing command above to create your first bill.
                    </td>
                  </tr>
                ) : (
                  recentSales.map((s) => {
                    const splits: string[] = [];
                    if (s.payments.cash > 0) splits.push(`Cash ${formatINR(s.payments.cash)}`);
                    if (s.payments.upi > 0) splits.push(`UPI ${formatINR(s.payments.upi)}`);
                    if (s.payments.card > 0) splits.push(`Card ${formatINR(s.payments.card)}`);
                    if (s.payments.credit > 0) splits.push(`Udhaar ${formatINR(s.payments.credit)}`);
                    return (
                      <tr key={s.id} className="hover:bg-[#151935]/60">
                        <td className="py-2.5 pr-3 font-mono text-[#A78BFA] whitespace-nowrap">{s.invoiceNo}</td>
                        <td className="py-2.5 pr-3 text-white">{s.customerName || 'Walk-in Customer'}</td>
                        <td className="py-2.5 pr-3 text-[#9296AD] tabular-nums">{splits.join(' · ') || 'Paid'}</td>
                        <td className="py-2.5 text-right font-mono font-semibold text-white tabular-nums whitespace-nowrap">
                          {formatINR(s.totalAmount)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
