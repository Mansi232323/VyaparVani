import React, { useCallback, useEffect, useState } from 'react';
import { UserPlus, Volume2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageVoiceTextBar } from '../components/PageVoiceTextBar';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { formatINR } from '../utils/businessRules';
import { useVoiceEngine } from '../voice/useVoiceEngine';
import type { Customer } from '../types/index';

export function CustomersPage() {
  const { activeBusiness, language, dataVersion, bumpDataVersion } = useApp();
  const { speak } = useVoiceEngine(language);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [segment, setSegment] = useState<'all' | Customer['segment']>('all');
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [newSeg, setNewSeg] = useState<Customer['segment']>('regular');
  const [creditLimit, setCreditLimit] = useState('5000');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!activeBusiness?.id) return;
    const res = await api.getCustomers(activeBusiness.id);
    setCustomers(res.customers);
  }, [activeBusiness?.id]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness || !name.trim()) return;
    setSaving(true);
    try {
      await api.createCustomer(activeBusiness.id, {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        segment: newSeg,
        creditLimit: Number(creditLimit || 5000),
      });
      setName('');
      setPhone('');
      setEmail('');
      bumpDataVersion();
    } finally {
      setSaving(false);
    }
  };

  const filtered = customers.filter((c) => {
    const segOk = segment === 'all' || c.segment === segment;
    const searchOk =
      !search.trim() ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone.toLowerCase().includes(search.toLowerCase());
    return segOk && searchOk;
  });

  const handleLocalCommand = async (text: string) => {
    const lower = text.toLowerCase();
    if (/\b(show|filter|dikhao)\b/i.test(lower) && /\b(vip|regular|at[\s_-]?risk|new|all)\b/i.test(lower)) {
      const nextSeg: 'all' | Customer['segment'] = /\bvip\b/i.test(lower)
        ? 'vip'
        : /\bat[\s_-]?risk\b/i.test(lower)
        ? 'at_risk'
        : /\bregular\b/i.test(lower)
        ? 'regular'
        : /\bnew\b/i.test(lower)
        ? 'new'
        : 'all';
      setSegment(nextSeg);
      const count = nextSeg === 'all' ? customers.length : customers.filter((c) => c.segment === nextSeg).length;
      return {
        handled: true,
        message: `Showing ${count} ${nextSeg.replace('_', ' ')} customer(s).`,
      };
    }
    return null;
  };

  return (
    <AppShell title="Customer Intelligence" onSearchChange={setSearch} searchValue={search}>
      <div className="space-y-6">
        <PageVoiceTextBar
          title="Customers"
          placeholder="Speak or type e.g. 'Add VIP customer Meena Gupta phone 9811223344 limit 15000' or 'Show VIP'"
          quickPrompts={[
            'Add VIP customer Meena Gupta phone 9811223344 limit 15000',
            'Show VIP customers',
            'Ramesh ka balance kitna hai?',
          ]}
          onLocalCommand={handleLocalCommand}
        />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4 h-fit">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-[#8157FF]" />
            <h2 className="text-sm font-semibold text-white">Add Customer Profile</h2>
          </div>

          <form onSubmit={handleAdd} className="space-y-3">
            <div>
              <label htmlFor="cust-name" className="block text-xs text-[#9296AD] mb-1">
                Full Name *
              </label>
              <input
                id="cust-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Anjali Verma"
                className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="cust-phone" className="block text-xs text-[#9296AD] mb-1">
                Phone / WhatsApp
              </label>
              <input
                id="cust-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98110 12345"
                className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="cust-email" className="block text-xs text-[#9296AD] mb-1">
                Email
              </label>
              <input
                id="cust-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cust-seg" className="block text-xs text-[#9296AD] mb-1">
                  Segment
                </label>
                <select
                  id="cust-seg"
                  value={newSeg}
                  onChange={(e) => setNewSeg(e.target.value as Customer['segment'])}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-2.5 py-2 text-xs text-white"
                >
                  <option value="vip">VIP</option>
                  <option value="regular">Regular</option>
                  <option value="new">New</option>
                  <option value="at_risk">At Risk</option>
                </select>
              </div>
              <div>
                <label htmlFor="cust-limit" className="block text-xs text-[#9296AD] mb-1">
                  Credit Limit (₹)
                </label>
                <input
                  id="cust-limit"
                  type="number"
                  min={0}
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(e.target.value)}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-2.5 py-2 text-xs font-mono text-white"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-[#8157FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E44F2]"
            >
              {saving ? 'Adding...' : 'Save Customer'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 rounded-lg border border-[#242847] bg-[#12152B] p-1">
              {(['all', 'vip', 'regular', 'at_risk', 'new'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSegment(s)}
                  className={`rounded-md px-3 py-1 text-xs font-medium capitalize ${
                    segment === s ? 'bg-[#8157FF] text-white' : 'text-[#9296AD] hover:text-white'
                  }`}
                >
                  {s.replace('_', ' ')}
                </button>
              ))}
            </div>
            <span className="text-xs font-mono text-[#9296AD] tabular-nums">
              {filtered.length} customers
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((c) => (
              <div key={c.id} className="rounded-xl border border-[#242847] bg-[#12152B] p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">{c.name}</h3>
                    <p className="text-xs text-[#9296AD]">
                      {c.segment.toUpperCase().replace('_', ' ')} · {c.phone || 'No phone'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums ${
                        c.outstandingBalance > 0 ? 'text-[#F3B64A]' : 'text-[#32C997]'
                      }`}
                    >
                      {c.outstandingBalance > 0 ? `Due ${formatINR(c.outstandingBalance)}` : 'Settled'}
                    </span>
                    <button
                      type="button"
                      aria-label={`Hear summary for ${c.name}`}
                      onClick={() =>
                        speak(
                          `${c.name}, ${c.segment.replace('_', ' ')} customer. Lifetime spend ${formatINR(c.totalSpent)}, pending balance ${formatINR(c.outstandingBalance)}.`,
                        )
                      }
                      className="rounded border border-[#242847] p-1 text-[#9296AD] hover:text-white"
                    >
                      <Volume2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 border-t border-[#202442] pt-2.5 text-xs">
                  <div>
                    <p className="text-[#9296AD]">Lifetime Spend</p>
                    <p className="font-mono font-semibold text-white tabular-nums">
                      {formatINR(c.totalSpent)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#9296AD]">Credit Limit</p>
                    <p className="font-mono font-semibold text-white tabular-nums">
                      {formatINR(c.creditLimit)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      </div>
    </AppShell>
  );
}
