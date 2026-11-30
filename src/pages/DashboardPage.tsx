import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Bot,
  Download,
  Mic,
  RefreshCw,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { formatINR } from '../utils/businessRules';
import type { DashboardSummary } from '../types/index';

export function DashboardPage() {
  const { activeBusiness, dataVersion, setVoiceDrawerOpen } = useApp();
  const navigate = useNavigate();
  const [days, setDays] = useState(30);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeBusiness?.id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getDashboard(activeBusiness.id, days);
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [activeBusiness?.id, days]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const filteredSales =
    summary?.recentSales.filter(
      (s) =>
        !search.trim() ||
        s.invoiceNo.toLowerCase().includes(search.toLowerCase()) ||
        (s.customerName || '').toLowerCase().includes(search.toLowerCase()),
    ) || [];

  return (
    <AppShell title="Business Command Dashboard" onSearchChange={setSearch} searchValue={search}>
      <div className="space-y-6">
        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 rounded-lg border border-[#242847] bg-[#12152B] p-1">
            {[
              { label: '7D', val: 7 },
              { label: '30D', val: 30 },
              { label: '90D', val: 90 },
            ].map((opt) => (
              <button
                key={opt.val}
                type="button"
                onClick={() => setDays(opt.val)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  days === opt.val
                    ? 'bg-[#8157FF] text-white'
                    : 'text-[#9296AD] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setVoiceDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#8157FF]/50 bg-[#8157FF]/15 px-3 py-1.5 text-xs font-semibold text-[#A78BFA] hover:bg-[#8157FF]/25 whitespace-nowrap"
            >
              <Mic className="h-3.5 w-3.5" />
              Speak Command
            </button>
            <button
              type="button"
              onClick={load}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#242847] bg-[#12152B] px-3 py-1.5 text-xs font-medium text-[#9296AD] hover:text-white whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            {activeBusiness && (
              <a
                href={`/api/reports/export?businessId=${encodeURIComponent(activeBusiness.id)}&type=sales`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#242847] bg-[#12152B] px-3 py-1.5 text-xs font-medium text-[#F5F5FA] hover:border-[#8157FF]/50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </a>
            )}
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-[#F06C7A]/40 bg-[#F06C7A]/10 p-4 text-sm text-[#F06C7A]">
            {error}
          </div>
        )}

        {/* KPI Metrics Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4 min-w-0">
            <p className="text-xs text-[#9296AD]">Today&apos;s Sales</p>
            <p className="mt-2 font-mono text-lg xl:text-xl font-bold text-white tabular-nums whitespace-nowrap">
              {loading || !summary ? '—' : formatINR(summary.todaySales)}
            </p>
            <p className="mt-1 text-xs text-[#32C997] tabular-nums">
              {summary ? `${summary.todayTransactions} invoices today` : ''}
            </p>
          </div>

          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4 min-w-0">
            <p className="text-xs text-[#9296AD]">{days}-Day Revenue</p>
            <p className="mt-2 font-mono text-lg xl:text-xl font-bold text-white tabular-nums whitespace-nowrap">
              {loading || !summary ? '—' : formatINR(summary.monthlyRevenue)}
            </p>
            <p className="mt-1 text-xs text-[#9296AD] tabular-nums">
              Yesterday: {summary ? formatINR(summary.yesterdaySales) : '—'}
            </p>
          </div>

          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4 min-w-0">
            <p className="text-xs text-[#9296AD]">Outstanding Udhaar</p>
            <p className="mt-2 font-mono text-lg xl:text-xl font-bold text-[#F3B64A] tabular-nums whitespace-nowrap">
              {loading || !summary ? '—' : formatINR(summary.outstandingUdhaar)}
            </p>
            <button
              type="button"
              onClick={() => navigate('/app/credit')}
              className="mt-1 text-xs text-[#A78BFA] hover:underline"
            >
              Open Khata Ledger
            </button>
          </div>

          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4 min-w-0">
            <p className="text-xs text-[#9296AD]">Expenses ({days}d)</p>
            <p className="mt-2 font-mono text-lg xl:text-xl font-bold text-white tabular-nums whitespace-nowrap">
              {loading || !summary ? '—' : formatINR(summary.totalExpenses)}
            </p>
            <button
              type="button"
              onClick={() => navigate('/app/expenses')}
              className="mt-1 text-xs text-[#9296AD] hover:text-white"
            >
              Manage Expenses
            </button>
          </div>

          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4 min-w-0">
            <p className="text-xs text-[#9296AD]">Estimated Profit</p>
            <p
              className={`mt-2 font-mono text-lg xl:text-xl font-bold tabular-nums whitespace-nowrap ${
                (summary?.estimatedProfit ?? 0) >= 0 ? 'text-[#32C997]' : 'text-[#F06C7A]'
              }`}
            >
              {loading || !summary ? '—' : formatINR(summary.estimatedProfit)}
            </p>
            <p className="mt-1 text-xs text-[#9296AD]">After COGS &amp; expenses</p>
          </div>

          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4 min-w-0">
            <p className="text-xs text-[#9296AD]">Low-Stock SKUs</p>
            <p
              className={`mt-2 font-mono text-lg xl:text-xl font-bold tabular-nums whitespace-nowrap ${
                (summary?.lowStockCount ?? 0) > 0 ? 'text-[#F06C7A]' : 'text-[#32C997]'
              }`}
            >
              {loading || !summary ? '—' : summary.lowStockCount}
            </p>
            <button
              type="button"
              onClick={() => navigate('/app/reorder')}
              className="mt-1 text-xs text-[#A78BFA] hover:underline"
            >
              Reorder Predictions
            </button>
          </div>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 rounded-xl border border-[#242847] bg-[#12152B] p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-semibold text-white">Revenue vs Expenses (Last 7 Days)</h2>
                <p className="text-xs text-[#9296AD]">Live SQLite daily aggregation</p>
              </div>
              <span className="text-xs font-mono text-[#A78BFA] tabular-nums">
                Stock Value: {summary ? formatINR(summary.inventoryValue) : '—'}
              </span>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={summary?.salesTrend || []}>
                  <defs>
                    <linearGradient id="vvSalesGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8157FF" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#8157FF" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#202442" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" stroke="#9296AD" fontSize={11} tickLine={false} />
                  <YAxis stroke="#9296AD" fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#14172C',
                      borderColor: '#242847',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="sales"
                    name="Sales (₹)"
                    stroke="#8157FF"
                    strokeWidth={2}
                    fill="url(#vvSalesGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="expenses"
                    name="Expenses (₹)"
                    stroke="#D6B46A"
                    strokeWidth={2}
                    fill="transparent"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-4 rounded-xl border border-[#242847] bg-[#12152B] p-5">
            <h2 className="text-sm font-semibold text-white mb-1">Payment Mode Distribution</h2>
            <p className="text-xs text-[#9296AD] mb-4">Cash vs UPI vs Card vs Udhaar</p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary?.paymentDistribution || []}>
                  <CartesianGrid stroke="#202442" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="method" stroke="#9296AD" fontSize={11} tickLine={false} />
                  <YAxis stroke="#9296AD" fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#14172C',
                      borderColor: '#242847',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="amount" name="Amount (₹)" fill="#32C997" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Lower Intelligence Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Recent Sales */}
          <div className="lg:col-span-7 rounded-xl border border-[#242847] bg-[#12152B] p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-white">Recent Transactions</h2>
              <button
                type="button"
                onClick={() => navigate('/app/sales')}
                className="text-xs font-medium text-[#A78BFA] hover:text-white"
              >
                New Sale
              </button>
            </div>

            {filteredSales.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm text-[#9296AD]">No transactions recorded yet.</p>
                <button
                  type="button"
                  onClick={() => navigate('/app/sales')}
                  className="rounded-lg bg-[#8157FF] px-3.5 py-1.5 text-xs font-semibold text-white"
                >
                  Record First Sale
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#202442] text-[#9296AD]">
                      <th className="py-2 font-medium">Invoice</th>
                      <th className="py-2 font-medium">Customer</th>
                      <th className="py-2 font-medium">Mode</th>
                      <th className="py-2 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#202442]">
                    {filteredSales.slice(0, 6).map((s) => (
                      <tr key={s.id} className="hover:bg-[#171A30]/70">
                        <td className="py-2.5 font-mono text-[#F5F5FA]">{s.invoiceNo}</td>
                        <td className="py-2.5 text-[#F5F5FA]">{s.customerName}</td>
                        <td className="py-2.5 text-[#9296AD] capitalize">{s.paymentStatus}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-white">
                          {formatINR(s.totalAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Low Stock + Overdue Watchlist */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-xl border border-[#242847] bg-[#12152B] p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-white">Low-Stock Alerts</h2>
                <button
                  type="button"
                  onClick={() => navigate('/app/inventory')}
                  className="text-xs text-[#A78BFA] hover:text-white"
                >
                  Inventory
                </button>
              </div>
              {summary?.lowStockProducts.length ? (
                <div className="space-y-2">
                  {summary.lowStockProducts.slice(0, 4).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg bg-[#171A30] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <AlertTriangle className="h-3.5 w-3.5 text-[#F3B64A] shrink-0" />
                        <span className="text-[#F5F5FA] truncate">{p.name}</span>
                      </div>
                      <span className="font-mono tabular-nums text-[#F06C7A] shrink-0">
                        {p.stockQty} / {p.minStockLevel} {p.unit}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#32C997]">All products are sufficiently stocked.</p>
              )}
            </div>

            <div className="rounded-xl border border-[#242847] bg-[#12152B] p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-white">Recent Agent Execution</h2>
                <button
                  type="button"
                  onClick={() => navigate('/app/agents')}
                  className="text-xs text-[#A78BFA] hover:text-white"
                >
                  7-Agent Center
                </button>
              </div>
              <div className="space-y-2">
                {(summary?.recentAgentActivities || []).slice(0, 4).map((act) => (
                  <div
                    key={act.id}
                    className="flex items-start gap-2.5 rounded-lg bg-[#171A30] px-3 py-2 text-xs"
                  >
                    <Bot className="h-3.5 w-3.5 text-[#8157FF] mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-medium text-[#F5F5FA] truncate">
                        {act.agentName} · {act.action}
                      </p>
                      <p className="text-[#9296AD] truncate">{act.outputSummary}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
