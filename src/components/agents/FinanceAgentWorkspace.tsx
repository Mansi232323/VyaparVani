import React from 'react';
import { Volume2 } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatINR } from '../../utils/businessRules';
import type { DashboardSummary, Expense } from '../../types/index';

interface FinanceAgentWorkspaceProps {
  summary: DashboardSummary | null;
  expenses: Expense[];
  dailyBudget: number;
  onSpeak: (text: string) => void;
}

export function FinanceAgentWorkspace({
  summary,
  expenses,
  dailyBudget,
  onSpeak,
}: FinanceAgentWorkspaceProps) {
  const paymentData = summary?.paymentDistribution || [];

  const speakFinanceBrief = () => {
    if (!summary) return;
    onSpeak(
      `30 din ka total revenue ${summary.monthlyRevenue} rupaye, kharcha ${summary.totalExpenses} rupaye, aur estimated net profit ${summary.estimatedProfit} rupaye hai.`,
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#23284A] bg-[#10142A] p-4">
          <p className="text-xs text-[#9296AD]">30-Day Revenue</p>
          <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {formatINR(summary?.monthlyRevenue ?? 0)}
          </p>
          <button
            type="button"
            onClick={speakFinanceBrief}
            className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#A78BFA] hover:text-white"
          >
            <Volume2 className="h-3 w-3" />
            <span>Speak P&amp;L Report</span>
          </button>
        </div>

        <div className="rounded-xl border border-[#23284A] bg-[#10142A] p-4">
          <p className="text-xs text-[#9296AD]">30-Day Expenses</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#F06C7A] tabular-nums">
            {formatINR(summary?.totalExpenses ?? 0)}
          </p>
          <p className="text-[11px] text-[#9296AD] mt-1 tabular-nums">{expenses.length} recorded vouchers</p>
        </div>

        <div className="rounded-xl border border-[#23284A] bg-[#10142A] p-4">
          <p className="text-xs text-[#9296AD]">Estimated Net Profit</p>
          <p className={`mt-1 font-display text-2xl font-bold tabular-nums ${(summary?.estimatedProfit ?? 0) >= 0 ? 'text-[#32C997]' : 'text-[#F06C7A]'}`}>
            {formatINR(summary?.estimatedProfit ?? 0)}
          </p>
          <p className="text-[11px] text-[#9296AD] mt-1">After COGS &amp; operating expenses</p>
        </div>

        <div className="rounded-xl border border-[#23284A] bg-[#10142A] p-4">
          <p className="text-xs text-[#9296AD]">Daily Purchase Budget</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#D6B46A] tabular-nums">
            {formatINR(dailyBudget)}
          </p>
          <p className="text-[11px] text-[#9296AD] mt-1">Used to validate PO approvals</p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Payment Channel Settlement Chart */}
        <div className="xl:col-span-7 rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Settlement Channel Reconciliation</h3>
            <p className="text-xs text-[#9296AD]">Cash vs UPI vs Card vs Udhaar volume over 30 days</p>
          </div>
          <div className="h-64 w-full">
            {paymentData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#9296AD]">
                No payment settlements recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={paymentData}>
                  <XAxis dataKey="method" stroke="#9296AD" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="#9296AD" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#090B18',
                      border: '1px solid #23284A',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#F5F5FA',
                    }}
                  />
                  <Bar dataKey="amount" fill="#8157FF" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Recent Shop Expenses */}
        <div className="xl:col-span-5 rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Recent Expense Vouchers</h3>
            <p className="text-xs text-[#9296AD]">Say &ldquo;Electricity bill 1200 rupaye&rdquo; above to log via voice</p>
          </div>
          <div className="divide-y divide-[#202442]">
            {expenses.length === 0 ? (
              <p className="py-6 text-xs text-[#9296AD]">No expenses recorded yet.</p>
            ) : (
              expenses.slice(0, 7).map((ex) => (
                <div key={ex.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">{ex.category}</p>
                    <p className="text-[11px] text-[#9296AD] truncate">
                      {ex.description} · {ex.paymentMethod.toUpperCase()}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-[#F06C7A] tabular-nums whitespace-nowrap">
                    {formatINR(ex.amount)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
