import React, { useCallback, useEffect, useState } from 'react';
import { Shirt, Volume2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageVoiceTextBar } from '../components/PageVoiceTextBar';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { formatINR } from '../utils/businessRules';
import { useVoiceEngine } from '../voice/useVoiceEngine';
import type { BoutiqueVariant } from '../types/index';

export function BoutiquePage() {
  const { activeBusiness, businesses, language, setActiveBusinessId, dataVersion, bumpDataVersion } = useApp();
  const { speak } = useVoiceEngine(language);
  const [variants, setVariants] = useState<BoutiqueVariant[]>([]);
  const [garmentName, setGarmentName] = useState('');
  const [size, setSize] = useState('M');
  const [color, setColor] = useState('Royal Blue');
  const [fabric, setFabric] = useState('Chanderi Silk');
  const [price, setPrice] = useState('1890');
  const [stockQty, setStockQty] = useState('3');
  const [customerName, setCustomerName] = useState('');
  const [chest, setChest] = useState('');
  const [waist, setWaist] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!activeBusiness?.id) return;
    const res = await api.getBoutiqueVariants(activeBusiness.id);
    setVariants(res.variants);
  }, [activeBusiness?.id]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const boutiqueBiz = businesses.find((b) => b.type === 'boutique');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness || !garmentName.trim()) return;
    setSaving(true);
    try {
      await api.createBoutiqueVariant(activeBusiness.id, {
        garmentName: garmentName.trim(),
        size,
        color,
        fabric,
        price: Number(price || 0),
        stockQty: Number(stockQty || 1),
        customerName: customerName.trim(),
        measurements: { chest, waist, notes },
        alterationStatus: customerName.trim() ? 'pending' : 'none',
        orderStatus: customerName.trim() ? 'ordered' : 'catalogue',
      });
      setGarmentName('');
      setCustomerName('');
      setChest('');
      setWaist('');
      setNotes('');
      bumpDataVersion();
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateStatus = async (id: string, alterationStatus: BoutiqueVariant['alterationStatus']) => {
    if (!activeBusiness) return;
    await api.updateBoutiqueVariant(activeBusiness.id, id, { alterationStatus });
    bumpDataVersion();
  };

  const handleLocalCommand = async (text: string) => {
    const lower = text.toLowerCase();
    const stMatch = lower.match(/\b(none|pending|in_progress|in progress|ready)\b/i);
    if (stMatch && /\b(alteration|mark|status|update)\b/i.test(lower)) {
      const normalized = stMatch[1].replace(' ', '_') as BoutiqueVariant['alterationStatus'];
      const target =
        variants.find(
          (v) =>
            lower.includes(v.garmentName.toLowerCase()) ||
            (v.customerName && lower.includes(v.customerName.toLowerCase())),
        ) ||
        variants.find((v) => v.alterationStatus !== 'none' && v.alterationStatus !== normalized) ||
        variants[0];
      if (!target) {
        return { handled: true, message: 'No boutique garments found in the active workspace.' };
      }
      await handleUpdateStatus(target.id, normalized);
      return {
        handled: true,
        message: `Updated ${target.garmentName} alteration status to ${normalized.replace('_', ' ').toUpperCase()}.`,
      };
    }
    return null;
  };

  return (
    <AppShell title="Boutique Mode — Catalogue, Sizes & Alterations">
      <div className="space-y-6">
        <PageVoiceTextBar
          title="Boutique Mode"
          placeholder="Speak or type e.g. 'Add Royal Silk Kurti size M price 1890 stock 4' or 'Blue kurti size M check karo'"
          quickPrompts={[
            'Add Royal Silk Kurti size M price 1890 stock 4',
            'Blue kurti size M ki inventory check karo',
            'Mark alteration ready',
          ]}
          extraActions={
            <button
              type="button"
              onClick={() =>
                speak(
                  `Boutique catalogue has ${variants.length} garment variants, with ${
                    variants.filter((v) => v.alterationStatus === 'pending' || v.alterationStatus === 'in_progress').length
                  } active alteration orders.`,
                )
              }
              className="inline-flex items-center gap-1 rounded-lg border border-[#242847] bg-[#171A30] px-2.5 py-1 text-[11px] font-medium text-[#A78BFA] hover:text-white whitespace-nowrap shrink-0"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Hear Catalogue
            </button>
          }
          onLocalCommand={handleLocalCommand}
        />
        {activeBusiness?.type !== 'boutique' && boutiqueBiz && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D6B46A]/40 bg-[#D6B46A]/10 px-4 py-3 text-xs">
            <span className="text-[#F5F5FA]">
              Currently viewing <strong>{activeBusiness?.name}</strong> ({activeBusiness?.type} mode). Switch to your Boutique workspace for seeded ethnic wear &amp; alteration orders?
            </span>
            <button
              type="button"
              onClick={() => setActiveBusinessId(boutiqueBiz.id)}
              className="rounded-lg bg-[#D6B46A] px-3 py-1.5 font-semibold text-[#090B18]"
            >
              Switch to {boutiqueBiz.name}
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4 h-fit">
            <div className="flex items-center gap-2">
              <Shirt className="h-4 w-4 text-[#A78BFA]" />
              <h2 className="text-sm font-semibold text-white">Add Garment / Custom Order</h2>
            </div>

            <form onSubmit={handleAdd} className="space-y-3">
              <div>
                <label htmlFor="btq-name" className="block text-xs text-[#9296AD] mb-1">
                  Garment Name *
                </label>
                <input
                  id="btq-name"
                  type="text"
                  required
                  value={garmentName}
                  onChange={(e) => setGarmentName(e.target.value)}
                  placeholder="e.g. Emerald Anarkali Gown"
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="btq-size" className="block text-xs text-[#9296AD] mb-1">
                    Size
                  </label>
                  <select
                    id="btq-size"
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-2 py-2 text-xs text-white"
                  >
                    {['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free'].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="btq-color" className="block text-xs text-[#9296AD] mb-1">
                    Color
                  </label>
                  <input
                    id="btq-color"
                    type="text"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-2 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="btq-qty" className="block text-xs text-[#9296AD] mb-1">
                    Stock
                  </label>
                  <input
                    id="btq-qty"
                    type="number"
                    min={0}
                    value={stockQty}
                    onChange={(e) => setStockQty(e.target.value)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-2 py-2 text-xs font-mono text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="btq-fabric" className="block text-xs text-[#9296AD] mb-1">
                    Fabric
                  </label>
                  <input
                    id="btq-fabric"
                    type="text"
                    value={fabric}
                    onChange={(e) => setFabric(e.target.value)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="btq-price" className="block text-xs text-[#9296AD] mb-1">
                    Price (₹)
                  </label>
                  <input
                    id="btq-price"
                    type="number"
                    min={0}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="btq-cust" className="block text-xs text-[#9296AD] mb-1">
                  Customer Name (if custom / alteration)
                </label>
                <input
                  id="btq-cust"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="btq-chest" className="block text-xs text-[#9296AD] mb-1">
                    Chest / Bust
                  </label>
                  <input
                    id="btq-chest"
                    type="text"
                    value={chest}
                    onChange={(e) => setChest(e.target.value)}
                    placeholder='e.g. 38"'
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="btq-waist" className="block text-xs text-[#9296AD] mb-1">
                    Waist
                  </label>
                  <input
                    id="btq-waist"
                    type="text"
                    value={waist}
                    onChange={(e) => setWaist(e.target.value)}
                    placeholder='e.g. 32"'
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="btq-notes" className="block text-xs text-[#9296AD] mb-1">
                  Tailoring Notes
                </label>
                <input
                  id="btq-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Sleeve length / fall & pico"
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-lg bg-[#8157FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E44F2]"
              >
                {saving ? 'Saving...' : 'Save Garment Variant'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-white">Clothing Catalogue &amp; Alteration Tracker</h2>
            {variants.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#9296AD]">
                No garments or alteration orders in this workspace yet. Add one on the left, speak/type a command above, or switch to your Boutique workspace.
              </p>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {variants.map((v) => (
                <div key={v.id} className="rounded-xl border border-[#202442] bg-[#171A30] p-4 text-xs space-y-2.5">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-white">{v.garmentName}</h3>
                      <p className="text-[#9296AD]">
                        Size {v.size} · {v.color} · {v.fabric}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-[#32C997] tabular-nums">
                      {formatINR(v.price)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#9296AD] font-mono">
                    <span>Stock: {v.stockQty} pcs</span>
                    <span>Order: {v.orderStatus}</span>
                  </div>
                  {v.customerName && (
                    <div className="rounded-lg bg-[#090B18] p-2.5 space-y-1">
                      <p className="font-semibold text-[#D6B46A]">Customer: {v.customerName}</p>
                      <p className="text-[#9296AD]">
                        Measurements: {v.measurements.chest ? `Chest ${v.measurements.chest}` : ''}{' '}
                        {v.measurements.waist ? `· Waist ${v.measurements.waist}` : ''}{' '}
                        {v.measurements.notes ? `· ${v.measurements.notes}` : ''}
                      </p>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[#9296AD] mr-1">Alteration:</span>
                    {(['none', 'pending', 'in_progress', 'ready'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleUpdateStatus(v.id, st)}
                        className={`rounded px-2 py-0.5 text-[11px] capitalize ${
                          v.alterationStatus === st
                            ? 'bg-[#8157FF] text-white'
                            : 'border border-[#242847] text-[#9296AD] hover:text-white'
                        }`}
                      >
                        {st.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
