import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, Building2, ChefHat, Layers, Shirt, ShoppingBag, Store } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { LANGUAGE_ADAPTERS } from '../voice/languages';
import type { BusinessType, LanguageCode } from '../types/index';

const BUSINESS_TYPES: {
  id: BusinessType;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'kirana', label: 'Kirana & Groceries', desc: 'Daily provisions, dairy, staples & udhaar khata', icon: Store },
  { id: 'boutique', label: 'Boutique & Apparel', desc: 'Sizes, colors, tailoring measurements & alterations', icon: Shirt },
  { id: 'restaurant', label: 'Restaurant & Cafe', desc: 'Table orders, kitchen KOT & menu billing', icon: ChefHat },
  { id: 'wholesale', label: 'Wholesale & Distribution', desc: 'Bulk purchase orders, supplier payables & GST bills', icon: Layers },
  { id: 'retail', label: 'Medical / Electronics Retail', desc: 'SKU tracking, low-stock alerts & warranty receipts', icon: ShoppingBag },
  { id: 'service', label: 'Service Business', desc: 'Salons, repair shops & service invoicing', icon: Briefcase },
];

export function OnboardingPage() {
  const { refreshBusinesses, setActiveBusinessId } = useApp();
  const navigate = useNavigate();

  const [selectedType, setSelectedType] = useState<BusinessType>('kirana');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [address, setAddress] = useState('');
  const [language, setLanguage] = useState<LanguageCode>('hinglish');
  const [dailyBudget, setDailyBudget] = useState('15000');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter your business name.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await api.createBusiness({
        name: name.trim(),
        type: selectedType,
        phone: phone.trim(),
        gstin: gstin.trim(),
        address: address.trim(),
        language,
        dailyPurchaseBudget: Number(dailyBudget || 15000),
      });
      await refreshBusinesses();
      setActiveBusinessId(res.business.id);
      navigate('/app');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create business.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090B18] text-[#F5F5FA] p-6 flex items-center justify-center">
      <div className="w-full max-w-3xl rounded-2xl border border-[#242847] bg-[#12152B] p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-[#202442] pb-4">
          <div className="flex items-center gap-3">
            <Building2 className="h-6 w-6 text-[#8157FF]" />
            <div>
              <h1 className="font-display text-xl font-bold text-white">Business Onboarding</h1>
              <p className="text-xs text-[#9296AD]">Choose your business mode and configure voice defaults</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/app')}
            className="text-xs text-[#9296AD] hover:text-white"
          >
            Back to Dashboard
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <p className="text-xs font-semibold text-[#A78BFA] mb-3">01. Select Business Mode</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {BUSINESS_TYPES.map((bt) => {
                const Icon = bt.icon;
                const active = selectedType === bt.id;
                return (
                  <button
                    key={bt.id}
                    type="button"
                    onClick={() => setSelectedType(bt.id)}
                    className={`rounded-xl border p-4 text-left transition-colors ${
                      active
                        ? 'border-[#8157FF] bg-[#8157FF]/15 text-white'
                        : 'border-[#242847] bg-[#171A30] text-[#9296AD] hover:border-[#8157FF]/40 hover:text-white'
                    }`}
                  >
                    <Icon className={`h-5 w-5 mb-2 ${active ? 'text-[#8157FF]' : 'text-[#D6B46A]'}`} />
                    <p className="text-sm font-semibold text-white">{bt.label}</p>
                    <p className="text-xs text-[#9296AD] mt-1">{bt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4">
            <p className="text-xs font-semibold text-[#A78BFA]">02. Business Profile</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="onb-name" className="block text-xs font-medium text-[#9296AD] mb-1">
                  Business Name *
                </label>
                <input
                  id="onb-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Kapoor Medical Store"
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-sm text-white focus:border-[#8157FF] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="onb-phone" className="block text-xs font-medium text-[#9296AD] mb-1">
                  Phone Number
                </label>
                <input
                  id="onb-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98110 55555"
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-sm text-white focus:border-[#8157FF] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="onb-gst" className="block text-xs font-medium text-[#9296AD] mb-1">
                  GSTIN (Optional)
                </label>
                <input
                  id="onb-gst"
                  type="text"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value)}
                  placeholder="07AABCS1429B1Z5"
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-sm text-white focus:border-[#8157FF] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="onb-budget" className="block text-xs font-medium text-[#9296AD] mb-1">
                  Daily Reorder Budget (INR)
                </label>
                <input
                  id="onb-budget"
                  type="number"
                  min={500}
                  value={dailyBudget}
                  onChange={(e) => setDailyBudget(e.target.value)}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-sm text-white font-mono tabular-nums focus:border-[#8157FF] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="onb-lang" className="block text-xs font-medium text-[#9296AD] mb-1">
                  Preferred Voice Language
                </label>
                <select
                  id="onb-lang"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-sm text-white focus:border-[#8157FF] focus:outline-none"
                >
                  {LANGUAGE_ADAPTERS.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} ({l.nativeName})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="onb-addr" className="block text-xs font-medium text-[#9296AD] mb-1">
                  Shop Address
                </label>
                <input
                  id="onb-addr"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Market Road, City"
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-sm text-white focus:border-[#8157FF] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {error && <p className="text-xs text-[#F06C7A]">{error}</p>}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/app')}
              className="rounded-lg border border-[#242847] px-4 py-2 text-sm font-medium text-[#9296AD] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#8157FF] px-5 py-2 text-sm font-semibold text-white hover:bg-[#6E44F2]"
            >
              {saving ? 'Creating...' : 'Create Business Workspace'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
