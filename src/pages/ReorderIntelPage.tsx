import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShoppingCart, TrendingUp, Volume2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageVoiceTextBar } from '../components/PageVoiceTextBar';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { formatINR } from '../utils/businessRules';
import { useVoiceEngine } from '../voice/useVoiceEngine';
import type { ReorderRecommendation, Supplier } from '../types/index';

export function ReorderIntelPage() {
  const { activeBusiness, language, dataVersion, bumpDataVersion } = useApp();
  const { speak } = useVoiceEngine(language);
  const navigate = useNavigate();
  const [recs, setRecs] = useState<ReorderRecommendation[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [creatingPo, setCreatingPo] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeBusiness?.id) return;
    const [invRes, supRes] = await Promise.all([
      api.getInventory(activeBusiness.id),
      api.getSuppliers(activeBusiness.id),
    ]);
    setRecs(invRes.reorderRecommendations);
    setSuppliers(supRes.suppliers);
    if (!selectedSupplierId && supRes.suppliers.length > 0) {
      setSelectedSupplierId(supRes.suppliers[0].id);
    }
  }, [activeBusiness?.id, selectedSupplierId]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const totalEstimatedCost = recs.reduce((s, r) => s + r.estimatedCost, 0);

  const handleGeneratePO = async () => {
    if (!activeBusiness || recs.length === 0) return;
    const supplier = suppliers.find((s) => s.id === selectedSupplierId) || suppliers[0];
    if (!supplier) {
      setStatusMsg('Please add a supplier first under Suppliers & POs.');
      return;
    }

    setCreatingPo(true);
    try {
      const items = recs.map((r) => ({
        productId: r.productId,
        name: r.productName,
        quantity: r.suggestedOrderQty,
        unitCost: Math.round(r.estimatedCost / Math.max(1, r.suggestedOrderQty)),
      }));
      const whatsappDraft = `Namaste ${supplier.name} ji, ${activeBusiness.name} ke liye reorder list: ${items
        .map((i) => `${i.quantity} ${i.name}`)
        .join(', ')}. Estimated bill ${formatINR(totalEstimatedCost)}. Kripya availability confirm karein. Dhanyavaad!`;

      await api.createPurchaseOrder(activeBusiness.id, {
        supplierId: supplier.id,
        items,
        whatsappDraft,
      });
      bumpDataVersion();
      setStatusMsg(`Created Draft PO (${formatINR(totalEstimatedCost)}) for ${supplier.name}.`);
    } finally {
      setCreatingPo(false);
    }
  };

  return (
    <AppShell title="Smart Reorder Prediction">
      <div className="space-y-6">
        <PageVoiceTextBar
          title="Reorder Intel"
          placeholder="Speak or type e.g. 'Stock kam hai aur supplier ko order bhejne ke liye message bana do'"
          quickPrompts={[
            'Stock kam hai aur supplier ko order bhejne ke liye message bana do',
            'Kaun se items low stock mein hain?',
          ]}
          extraActions={
            <button
              type="button"
              onClick={() =>
                speak(
                  recs.length > 0
                    ? `${recs.length} items need reordering with total estimated cost ${formatINR(totalEstimatedCost)}. Top priority is ${recs[0].productName}, suggested ${recs[0].suggestedOrderQty} units.`
                    : 'All products have healthy stock cover. No urgent reorders needed.',
                )
              }
              className="inline-flex items-center gap-1 rounded-lg border border-[#242847] bg-[#171A30] px-2.5 py-1 text-[11px] font-medium text-[#A78BFA] hover:text-white whitespace-nowrap shrink-0"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Hear Reorder Brief
            </button>
          }
          onConfirmed={(outcome) => setStatusMsg(outcome.message)}
        />
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#242847] bg-[#12152B] p-5">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#8157FF]" />
              <h2 className="text-sm font-semibold text-white">Stock Intelligence Agent Predictions</h2>
            </div>
            <p className="text-xs text-[#9296AD] mt-1">
              Calculated from 14-day sales velocity, remaining days of cover, and minimum thresholds.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select supplier for purchase order"
              value={selectedSupplierId}
              onChange={(e) => setSelectedSupplierId(e.target.value)}
              className="rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={creatingPo || recs.length === 0}
              onClick={handleGeneratePO}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#8157FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E44F2] disabled:opacity-50"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              {creatingPo ? 'Creating PO...' : `Generate Supplier PO (${formatINR(totalEstimatedCost)})`}
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="flex items-center justify-between rounded-xl border border-[#32C997]/40 bg-[#32C997]/10 px-4 py-3 text-xs text-[#32C997]">
            <span>{statusMsg}</span>
            <button
              type="button"
              onClick={() => navigate('/app/suppliers')}
              className="font-semibold underline"
            >
              View in Suppliers &amp; POs
            </button>
          </div>
        )}

        <div className="rounded-xl border border-[#242847] bg-[#12152B] p-5">
          {recs.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#32C997]">
              All SKUs have healthy days of cover. No urgent reorders needed.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#202442] text-[#9296AD]">
                    <th className="py-2 font-medium">Product</th>
                    <th className="py-2 font-medium">Priority</th>
                    <th className="py-2 text-right font-medium">Current / Min</th>
                    <th className="py-2 text-right font-medium">Daily Velocity</th>
                    <th className="py-2 text-right font-medium">Days Cover</th>
                    <th className="py-2 text-right font-medium">Suggested Qty</th>
                    <th className="py-2 text-right font-medium">Est. Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202442]">
                  {recs.map((r) => (
                    <tr key={r.productId} className="hover:bg-[#171A30]/60">
                      <td className="py-3 font-medium text-white">
                        {r.productName} <span className="text-[#9296AD]">· {r.category}</span>
                      </td>
                      <td
                        className={`py-3 font-semibold uppercase ${
                          r.urgency === 'critical' ? 'text-[#F06C7A]' : 'text-[#F3B64A]'
                        }`}
                      >
                        {r.urgency}
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-white">
                        {r.currentStock} / {r.minStockLevel} {r.unit}
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-[#9296AD]">
                        {r.dailyVelocity}/day
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-[#F3B64A]">
                        {r.daysRemaining}d
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums font-semibold text-[#32C997]">
                        +{r.suggestedOrderQty} {r.unit}
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-white">
                        {formatINR(r.estimatedCost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
