import React, { useCallback, useEffect, useState } from 'react';
import { Volume2, Wallet } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageVoiceTextBar } from '../components/PageVoiceTextBar';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { formatINR } from '../utils/businessRules';
import { useVoiceEngine } from '../voice/useVoiceEngine';
import type { Expense, Supplier } from '../types/index';

const CATEGORIES = ['Inventory Restock', 'Utilities', 'Rent', 'Staff Salary', 'Transport', 'Packaging', 'Operations'];

export function ExpensesPage() {
  const { activeBusiness, language, dataVersion, bumpDataVersion, isOffline, enqueueOfflineTransaction } = useApp();
  const { speak } = useVoiceEngine(language);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [category, setCategory] = useState('Utilities');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'card' | 'bank'>('upi');
  const [supplierId, setSupplierId] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeBusiness?.id) return;
    try {
      const [expRes, supRes] = await Promise.all([
        api.getExpenses(activeBusiness.id),
        api.getSuppliers(activeBusiness.id),
      ]);
      setExpenses(expRes.expenses);
      setSuppliers(supRes.suppliers);
    } catch {
      // ignore offline
    }
  }, [activeBusiness?.id]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness) return;
    const num = Number(amount);
    if (!description.trim() || !Number.isFinite(num) || num <= 0) return;

    const payload = {
      category,
      description: description.trim(),
      amount: num,
      paymentMethod,
      supplierId: supplierId || null,
    };

    if (isOffline) {
      enqueueOfflineTransaction({
        businessId: activeBusiness.id,
        kind: 'expense',
        label: `${category}: ${description.trim()}`,
        amount: num,
        endpoint: `/expenses?businessId=${activeBusiness.id}`,
        method: 'POST',
        body: payload,
      });
      setDescription('');
      setAmount('');
      setMsg(`Offline mode: Expense (${formatINR(num)}) queued for sync.`);
      return;
    }

    setSaving(true);
    try {
      await api.createExpense(activeBusiness.id, payload);
      setDescription('');
      setAmount('');
      setMsg(`Expense of ${formatINR(num)} logged.`);
      bumpDataVersion();
    } finally {
      setSaving(false);
    }
  };

  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);

  return (
    <AppShell title="Expense Management">
      <div className="space-y-6">
        <PageVoiceTextBar
          title="Expenses"
          placeholder="Speak or type e.g. 'Electricity bill 1800 rupaye UPI expense add karo' or 'Total kitna kharcha hua hai?'"
          quickPrompts={[
            'Electricity bill 1800 rupaye UPI expense add karo',
            'Shop rent 8000 cash kharcha likho',
            'Total kitna kharcha hua hai?',
          ]}
          extraActions={
            <button
              type="button"
              onClick={() => speak(`Total recorded expenses are ${formatINR(totalExpenses)} across ${expenses.length} entries.`)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#242847] bg-[#171A30] px-2.5 py-1 text-[11px] font-medium text-[#A78BFA] hover:text-white whitespace-nowrap shrink-0"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Hear Total
            </button>
          }
          onConfirmed={(outcome) => setMsg(outcome.message)}
        />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4 h-fit">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-[#D6B46A]" />
              <h2 className="text-sm font-semibold text-white">Log Business Expense</h2>
            </div>
            <span className="font-mono text-xs text-[#F3B64A] tabular-nums">
              {formatINR(totalExpenses)}
            </span>
          </div>

          {msg && (
            <div className="rounded-lg border border-[#32C997]/40 bg-[#32C997]/10 px-3 py-2 text-xs text-[#32C997]">
              {msg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label htmlFor="exp-cat" className="block text-xs text-[#9296AD] mb-1">
                Category
              </label>
              <select
                id="exp-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="exp-desc" className="block text-xs text-[#9296AD] mb-1">
                Description *
              </label>
              <input
                id="exp-desc"
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Monthly shop electricity bill"
                className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="exp-amt" className="block text-xs text-[#9296AD] mb-1">
                  Amount (₹) *
                </label>
                <input
                  id="exp-amt"
                  type="number"
                  min={1}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label htmlFor="exp-method" className="block text-xs text-[#9296AD] mb-1">
                  Paid Via
                </label>
                <select
                  id="exp-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as 'cash' | 'upi' | 'card' | 'bank')}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                >
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="bank">Bank Transfer</option>
                  <option value="card">Card</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="exp-sup" className="block text-xs text-[#9296AD] mb-1">
                Supplier (Optional)
              </label>
              <select
                id="exp-sup"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
              >
                <option value="">None</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-[#8157FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E44F2]"
            >
              {saving ? 'Recording...' : isOffline ? 'Queue Expense Offline' : 'Save Expense'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-8 rounded-xl border border-[#242847] bg-[#12152B] p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Expense Ledger</h2>
          <div className="overflow-x-auto">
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
                {expenses.map((ex) => (
                  <tr key={ex.id} className="hover:bg-[#171A30]/60">
                    <td className="py-2.5 font-mono text-[#9296AD]">{ex.expenseDate}</td>
                    <td className="py-2.5 font-medium text-[#A78BFA]">{ex.category}</td>
                    <td className="py-2.5 text-white">
                      {ex.description}
                      {ex.supplierName ? <span className="text-[#9296AD]"> · {ex.supplierName}</span> : null}
                    </td>
                    <td className="py-2.5 uppercase text-[#9296AD]">{ex.paymentMethod}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-[#F06C7A]">
                      {formatINR(ex.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      </div>
    </AppShell>
  );
}
