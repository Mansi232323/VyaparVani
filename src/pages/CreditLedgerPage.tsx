import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageSquare, Volume2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageVoiceTextBar } from '../components/PageVoiceTextBar';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { formatINR } from '../utils/businessRules';
import { useVoiceEngine } from '../voice/useVoiceEngine';
import type { CreditEntry, Customer } from '../types/index';

export function CreditLedgerPage() {
  const { activeBusiness, language, dataVersion, bumpDataVersion, isOffline, enqueueOfflineTransaction } = useApp();
  const navigate = useNavigate();
  const { speak } = useVoiceEngine(language);

  const [entries, setEntries] = useState<CreditEntry[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<'credit_given' | 'payment_received'>('credit_given');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'card'>('cash');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!activeBusiness?.id) return;
    try {
      const res = await api.getCredit(activeBusiness.id);
      setEntries(res.entries);
      setCustomers(res.customers);
      if (!selectedCustomerId && res.customers.length > 0) {
        setSelectedCustomerId(res.customers[0].id);
      }
    } catch {
      // ignore offline
    }
  }, [activeBusiness?.id, selectedCustomerId]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness) return;
    const numAmt = Number(amount);
    if (!selectedCustomerId || !Number.isFinite(numAmt) || numAmt <= 0) {
      setFeedback({ type: 'err', text: 'Select a customer and enter a positive amount.' });
      return;
    }

    if (isOffline) {
      const cust = customers.find((c) => c.id === selectedCustomerId);
      enqueueOfflineTransaction({
        businessId: activeBusiness.id,
        kind: mode === 'credit_given' ? 'credit' : 'credit_payment',
        label: `${mode === 'credit_given' ? 'Udhaar' : 'Repayment'}: ${cust?.name || 'Customer'}`,
        amount: numAmt,
        endpoint:
          mode === 'credit_given'
            ? `/credit?businessId=${activeBusiness.id}`
            : `/credit/${selectedCustomerId}/payment?businessId=${activeBusiness.id}`,
        method: 'POST',
        body: {
          customerId: selectedCustomerId,
          amount: numAmt,
          paymentMethod,
          description: description || 'Offline khata entry',
        },
      });
      setAmount('');
      setDescription('');
      setFeedback({ type: 'ok', text: `Queued offline (${formatINR(numAmt)}). Will sync when online.` });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      if (mode === 'credit_given') {
        const res = await api.addCredit(activeBusiness.id, {
          customerId: selectedCustomerId,
          amount: numAmt,
          description: description || 'Udhaar credit entry',
        });
        setFeedback({
          type: 'ok',
          text: `Added ${formatINR(numAmt)} udhaar for ${res.customerName}. New balance: ${formatINR(res.newBalance)}.${
            res.anomalyWarning ? ` Note: ${res.anomalyWarning}` : ''
          }`,
        });
      } else {
        const res = await api.recordCreditPayment(activeBusiness.id, selectedCustomerId, {
          amount: numAmt,
          paymentMethod,
          description: description || `Repayment via ${paymentMethod.toUpperCase()}`,
        });
        setFeedback({
          type: 'ok',
          text: `Recorded ${formatINR(numAmt)} repayment from ${res.customerName}. Remaining balance: ${formatINR(res.newBalance)}.`,
        });
      }
      setAmount('');
      setDescription('');
      bumpDataVersion();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Ledger update failed.' });
    } finally {
      setSaving(false);
    }
  };

  const totalOutstanding = customers.reduce((s, c) => s + c.outstandingBalance, 0);
  const filteredEntries = entries.filter(
    (e) =>
      !search.trim() ||
      e.customerName.toLowerCase().includes(search.toLowerCase()) ||
      e.description.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <AppShell title="Udhaar & Credit Ledger" onSearchChange={setSearch} searchValue={search}>
      <div className="space-y-6">
        <PageVoiceTextBar
          title="Udhaar Ledger"
          placeholder="Speak or type e.g. 'Ramesh ne 500 rupaye udhaar liya' or 'Kal Sita ne 300 cash diye'"
          quickPrompts={[
            'Ramesh ne 500 rupaye ka samaan udhaar liya',
            'Kal Sita ne 300 rupaye cash diye',
            'Ramesh ka kitna udhaar baaki hai?',
          ]}
          extraActions={
            <button
              type="button"
              onClick={() =>
                speak(`Total outstanding udhaar across all customers is ${formatINR(totalOutstanding)}.`)
              }
              className="inline-flex items-center gap-1 rounded-lg border border-[#242847] bg-[#171A30] px-2.5 py-1 text-[11px] font-medium text-[#A78BFA] hover:text-white whitespace-nowrap shrink-0"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Hear Total Due
            </button>
          }
          onConfirmed={(outcome) => setFeedback({ type: 'ok', text: outcome.message })}
        />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Entry Form */}
          <div className="lg:col-span-4 rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Record Khata Entry</h2>
              <span className="font-mono text-xs text-[#F3B64A] tabular-nums">
                Total Due: {formatINR(totalOutstanding)}
              </span>
            </div>

            <div className="flex rounded-lg border border-[#242847] bg-[#090B18] p-1">
              <button
                type="button"
                onClick={() => setMode('credit_given')}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium ${
                  mode === 'credit_given' ? 'bg-[#F3B64A]/20 text-[#F3B64A]' : 'text-[#9296AD]'
                }`}
              >
                Give Udhaar (+)
              </button>
              <button
                type="button"
                onClick={() => setMode('payment_received')}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium ${
                  mode === 'payment_received' ? 'bg-[#32C997]/20 text-[#32C997]' : 'text-[#9296AD]'
                }`}
              >
                Receive Payment (-)
              </button>
            </div>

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

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label htmlFor="cred-cust" className="block text-xs text-[#9296AD] mb-1">
                  Customer
                </label>
                <select
                  id="cred-cust"
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — Bal: {formatINR(c.outstandingBalance)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="cred-amt" className="block text-xs text-[#9296AD] mb-1">
                  Amount (₹)
                </label>
                <input
                  id="cred-amt"
                  type="number"
                  min={1}
                  step="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="500"
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-sm font-mono text-white"
                />
              </div>

              {mode === 'payment_received' && (
                <div>
                  <label htmlFor="cred-method" className="block text-xs text-[#9296AD] mb-1">
                    Payment Method
                  </label>
                  <select
                    id="cred-method"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as 'cash' | 'upi' | 'card')}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="cred-desc" className="block text-xs text-[#9296AD] mb-1">
                  Description / Items
                </label>
                <input
                  id="cred-desc"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Monthly groceries or partial payment"
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-lg bg-[#8157FF] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#6E44F2]"
              >
                {saving ? 'Saving...' : mode === 'credit_given' ? 'Add Udhaar Entry' : 'Record Repayment'}
              </button>
            </form>
          </div>

          {/* Outstanding Balances by Customer */}
          <div className="lg:col-span-8 rounded-xl border border-[#242847] bg-[#12152B] p-5">
            <h2 className="text-sm font-semibold text-white mb-4">Customer Credit Balances</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#202442] text-[#9296AD]">
                    <th className="py-2 font-medium">Customer</th>
                    <th className="py-2 font-medium">Phone</th>
                    <th className="py-2 text-right font-medium">Credit Limit</th>
                    <th className="py-2 text-right font-medium">Outstanding</th>
                    <th className="py-2 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202442]">
                  {customers
                    .filter((c) => c.outstandingBalance > 0)
                    .map((c) => (
                      <tr key={c.id} className="hover:bg-[#171A30]/60">
                        <td className="py-2.5 font-medium text-white">{c.name}</td>
                        <td className="py-2.5 text-[#9296AD] font-mono">{c.phone || '—'}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-[#9296AD]">
                          {formatINR(c.creditLimit)}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-[#F3B64A]">
                          {formatINR(c.outstandingBalance)}
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setMode('payment_received');
                                setSelectedCustomerId(c.id);
                                setAmount(String(c.outstandingBalance));
                              }}
                              className="rounded border border-[#32C997]/40 px-2 py-1 text-[11px] text-[#32C997] hover:bg-[#32C997]/15"
                            >
                              Settle
                            </button>
                            <button
                              type="button"
                              onClick={() => navigate(`/app/whatsapp?customerId=${c.id}`)}
                              className="inline-flex items-center gap-1 rounded border border-[#242847] px-2 py-1 text-[11px] text-[#A78BFA] hover:text-white"
                            >
                              <MessageSquare className="h-3 w-3" />
                              Remind
                            </button>
                            <button
                              type="button"
                              aria-label={`Hear balance for ${c.name}`}
                              onClick={() =>
                                speak(`${c.name} has an outstanding udhaar balance of ${formatINR(c.outstandingBalance)}.`)
                              }
                              className="inline-flex items-center gap-1 rounded border border-[#242847] px-2 py-1 text-[11px] text-[#9296AD] hover:text-white"
                            >
                              <Volume2 className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Full Ledger Timeline */}
        <div className="rounded-xl border border-[#242847] bg-[#12152B] p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Credit Ledger Statement History</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#202442] text-[#9296AD]">
                  <th className="py-2 font-medium">Date</th>
                  <th className="py-2 font-medium">Customer</th>
                  <th className="py-2 font-medium">Type</th>
                  <th className="py-2 font-medium">Notes</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                  <th className="py-2 text-right font-medium">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202442]">
                {filteredEntries.map((e) => (
                  <tr key={e.id} className="hover:bg-[#171A30]/60">
                    <td className="py-2.5 font-mono text-[#9296AD]">
                      {new Date(e.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                    </td>
                    <td className="py-2.5 font-medium text-white">{e.customerName}</td>
                    <td
                      className={`py-2.5 font-medium ${
                        e.entryType === 'credit_given' ? 'text-[#F3B64A]' : 'text-[#32C997]'
                      }`}
                    >
                      {e.entryType === 'credit_given' ? 'Credit Given' : 'Payment Received'}
                    </td>
                    <td className="py-2.5 text-[#9296AD]">{e.description}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-white">
                      {e.entryType === 'credit_given' ? '+' : '-'}
                      {formatINR(e.amount)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-[#F5F5FA]">
                      {formatINR(e.balanceAfter)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
