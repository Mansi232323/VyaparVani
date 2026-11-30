import React, { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Volume2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageVoiceTextBar } from '../components/PageVoiceTextBar';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { formatINR } from '../utils/businessRules';
import { useVoiceEngine } from '../voice/useVoiceEngine';
import type { DashboardSummary } from '../types/index';

export function FinanceAnalyticsPage() {
  const { activeBusiness, language, dataVersion } = useApp();
  const { speak } = useVoiceEngine(language);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);

  const load = useCallback(async () => {
    if (!activeBusiness?.id) return;
    const res = await api.getDashboard(activeBusiness.id, 30);
    setSummary(res);
  }, [activeBusiness?.id]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const cashAmt = summary?.paymentDistribution.find((p) => p.method === 'CASH')?.amount || 0;
  const upiAmt = summary?.paymentDistribution.find((p) => p.method === 'UPI')?.amount || 0;
  const cardAmt = summary?.paymentDistribution.find((p) => p.method === 'CARD')?.amount || 0;
  const creditAmt = summary?.paymentDistribution.find((p) => p.method === 'CREDIT')?.amount || 0;

  return (
    <AppShell title="Finance Intelligence & Reconciliation">
      <div className="space-y-6">
        <PageVoiceTextBar
          title="Finance Analytics"
          placeholder="Ask or speak e.g. 'Aaj ki total sales kitni hui?', 'Kal ki sales report batao', 'Total kharcha batao'"
          quickPrompts={[
            'Aaj ki total sales kitni hui?',
            'Kal ki sales report batao',
            'Total kitna kharcha hua hai?',
          ]}
          extraActions={
            summary ? (
              <button
                type="button"
                onClick={() =>
                  speak(
                    `30-day revenue is ${formatINR(summary.monthlyRevenue)}, operating expenses are ${formatINR(summary.totalExpenses)}, estimated net profit is ${formatINR(summary.estimatedProfit)}, and receivable udhaar is ${formatINR(summary.outstandingUdhaar)}. Cash ${formatINR(cashAmt)}, UPI ${formatINR(upiAmt)}.`,
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[#242847] bg-[#171A30] px-2.5 py-1 text-[11px] font-medium text-[#A78BFA] hover:text-white whitespace-nowrap shrink-0"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Hear Financial Brief
              </button>
            ) : undefined
          }
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4">
            <p className="text-xs text-[#9296AD]">30-Day Gross Revenue</p>
            <p className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
              {summary ? formatINR(summary.monthlyRevenue) : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4">
            <p className="text-xs text-[#9296AD]">Total Operating Expenses</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#F06C7A] tabular-nums">
              {summary ? formatINR(summary.totalExpenses) : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4">
            <p className="text-xs text-[#9296AD]">Estimated Net Profit</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#32C997] tabular-nums">
              {summary ? formatINR(summary.estimatedProfit) : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4">
            <p className="text-xs text-[#9296AD]">Receivable Udhaar</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#F3B64A] tabular-nums">
              {summary ? formatINR(summary.outstandingUdhaar) : '—'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl border border-[#242847] bg-[#12152B] p-5">
            <h2 className="text-sm font-semibold text-white mb-4">7-Day Cashflow Comparison</h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary?.salesTrend || []}>
                  <CartesianGrid stroke="#202442" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" stroke="#9296AD" fontSize={11} />
                  <YAxis stroke="#9296AD" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#14172C',
                      borderColor: '#242847',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="sales" name="Revenue (₹)" fill="#8157FF" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses (₹)" fill="#F06C7A" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-white">Payment Settlement Reconciliation</h2>
            <div className="space-y-3 text-xs">
              {[
                { label: 'Cash Drawer Collections', amount: cashAmt, note: 'Physical cash receipts & repayments' },
                { label: 'UPI / QR Settlements', amount: upiAmt, note: 'GPay, PhonePe, Paytm instant bank credits' },
                { label: 'Card POS Terminal', amount: cardAmt, note: 'Debit & credit card swipes' },
                { label: 'Credit (Udhaar) Issued', amount: creditAmt, note: 'Deferred customer receivables' },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between rounded-lg bg-[#171A30] p-3">
                  <div>
                    <p className="font-semibold text-white">{row.label}</p>
                    <p className="text-[#9296AD]">{row.note}</p>
                  </div>
                  <span className="font-mono text-sm font-bold text-white tabular-nums">
                    {formatINR(row.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
