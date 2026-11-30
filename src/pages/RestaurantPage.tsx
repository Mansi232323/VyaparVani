import React, { useCallback, useEffect, useState } from 'react';
import { ChefHat, Plus } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageVoiceTextBar } from '../components/PageVoiceTextBar';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { formatINR } from '../utils/businessRules';
import type { Product, RestaurantOrder, RestaurantTable } from '../types/index';

export function RestaurantPage() {
  const { activeBusiness, businesses, setActiveBusinessId, dataVersion, bumpDataVersion } = useApp();
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [orders, setOrders] = useState<RestaurantOrder[]>([]);
  const [menu, setMenu] = useState<Product[]>([]);
  const [selectedTable, setSelectedTable] = useState(4);
  const [selectedDishId, setSelectedDishId] = useState('');
  const [qty, setQty] = useState('1');
  const [draftItems, setDraftItems] = useState<{ productId?: string; name: string; quantity: number; price: number }[]>([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!activeBusiness?.id) return;
    const [restRes, prodRes] = await Promise.all([
      api.getRestaurantOverview(activeBusiness.id),
      api.getProducts(activeBusiness.id),
    ]);
    setTables(restRes.tables);
    setOrders(restRes.orders);
    setMenu(prodRes.products);
    if (!selectedDishId && prodRes.products.length > 0) {
      setSelectedDishId(prodRes.products[0].id);
    }
  }, [activeBusiness?.id, selectedDishId]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const restaurantBiz = businesses.find((b) => b.type === 'restaurant');

  const addDishToOrder = () => {
    const dish = menu.find((m) => m.id === selectedDishId);
    const q = Number(qty);
    if (!dish || !Number.isFinite(q) || q <= 0) return;
    setDraftItems((prev) => [...prev, { productId: dish.id, name: dish.name, quantity: q, price: dish.sellingPrice }]);
    setQty('1');
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness || draftItems.length === 0) return;
    setSaving(true);
    try {
      await api.createRestaurantOrder(activeBusiness.id, selectedTable, draftItems);
      setDraftItems([]);
      bumpDataVersion();
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (orderId: string, kitchenStatus: string) => {
    if (!activeBusiness) return;
    await api.updateRestaurantOrder(activeBusiness.id, orderId, { kitchenStatus });
    bumpDataVersion();
  };

  const handleSettleBill = async (orderId: string) => {
    if (!activeBusiness) return;
    await api.updateRestaurantOrder(activeBusiness.id, orderId, { kitchenStatus: 'served', paymentStatus: 'paid' });
    bumpDataVersion();
  };

  const handleLocalCommand = async (text: string) => {
    const lower = text.toLowerCase();
    const tableMatch = text.match(/table\s*(?:number|no\.?|#)?\s*(\d+)/i);
    const tblNum = tableMatch ? Number(tableMatch[1]) : selectedTable;

    if (/\b(settle|pay|free|clear)\b/i.test(lower) && /\b(table|bill|order)\b/i.test(lower)) {
      const target = orders.find((o) => o.tableNumber === tblNum && o.paymentStatus !== 'paid');
      if (!target) {
        return { handled: true, message: `No unpaid active order found for Table ${tblNum}.` };
      }
      await handleSettleBill(target.id);
      return {
        handled: true,
        message: `Settled Table ${tblNum} bill (${formatINR(target.totalAmount)}) and marked table available.`,
      };
    }

    const statusMatch = lower.match(/\b(pending|preparing|ready|served)\b/i);
    if (statusMatch && /\b(table|status|kot|order)\b/i.test(lower)) {
      const nextStatus = statusMatch[1].toLowerCase() as 'pending' | 'preparing' | 'ready' | 'served';
      const target = orders.find((o) => o.tableNumber === tblNum && o.paymentStatus !== 'paid') || orders.find((o) => o.tableNumber === tblNum);
      if (!target) {
        return { handled: true, message: `No active KOT order found for Table ${tblNum}.` };
      }
      await handleStatusChange(target.id, nextStatus);
      return {
        handled: true,
        message: `Updated Table ${tblNum} kitchen status to ${nextStatus.toUpperCase()}.`,
      };
    }

    if (tableMatch && /\b(select|open|switch)\b/i.test(lower)) {
      setSelectedTable(tblNum);
      return { handled: true, message: `Selected Table ${tblNum} for new KOT order.` };
    }

    return null;
  };

  return (
    <AppShell title="Restaurant Mode — Tables & Kitchen KOT">
      <div className="space-y-6">
        <PageVoiceTextBar
          title="Restaurant Mode"
          placeholder="Speak or type e.g. 'Restaurant ka table number 4 order add karo', 'Table 4 ready karo', 'Settle table 4 bill'"
          quickPrompts={[
            'Restaurant ka table number 4 order add karo',
            'Table 4 status ready karo',
            'Settle table 4 bill',
          ]}
          onLocalCommand={handleLocalCommand}
        />
        {activeBusiness?.type !== 'restaurant' && restaurantBiz && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D6B46A]/40 bg-[#D6B46A]/10 px-4 py-3 text-xs">
            <span className="text-[#F5F5FA]">
              Currently viewing <strong>{activeBusiness?.name}</strong> ({activeBusiness?.type} mode). Switch to your Restaurant business for seeded tables &amp; menu?
            </span>
            <button
              type="button"
              onClick={() => setActiveBusinessId(restaurantBiz.id)}
              className="rounded-lg bg-[#D6B46A] px-3 py-1.5 font-semibold text-[#090B18]"
            >
              Switch to {restaurantBiz.name}
            </button>
          </div>
        )}

        {/* Floor Tables */}
        <div className="rounded-xl border border-[#242847] bg-[#12152B] p-5">
          <h2 className="text-sm font-semibold text-white mb-3">Dining Floor Tables</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {tables.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTable(t.tableNumber)}
                className={`rounded-xl border p-3 text-left transition-colors ${
                  selectedTable === t.tableNumber
                    ? 'border-[#8157FF] bg-[#8157FF]/15'
                    : t.status === 'occupied'
                    ? 'border-[#F3B64A]/40 bg-[#F3B64A]/10'
                    : 'border-[#242847] bg-[#171A30]'
                }`}
              >
                <p className="font-mono text-sm font-bold text-white">Table {t.tableNumber}</p>
                <p className="text-[11px] text-[#9296AD] capitalize mt-1">
                  {t.status} · {t.seats} seats
                </p>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Add Table Order */}
          <div className="lg:col-span-5 rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4 h-fit">
            <div className="flex items-center gap-2">
              <ChefHat className="h-4 w-4 text-[#D6B46A]" />
              <h2 className="text-sm font-semibold text-white">New KOT Order — Table {selectedTable}</h2>
            </div>

            <div className="grid grid-cols-12 gap-2 items-end">
              <div className="col-span-7">
                <label htmlFor="rest-dish" className="block text-xs text-[#9296AD] mb-1">
                  Menu Item
                </label>
                <select
                  id="rest-dish"
                  value={selectedDishId}
                  onChange={(e) => setSelectedDishId(e.target.value)}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-2.5 py-2 text-xs text-white"
                >
                  {menu.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({formatINR(m.sellingPrice)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label htmlFor="rest-qty" className="block text-xs text-[#9296AD] mb-1">
                  Qty
                </label>
                <input
                  id="rest-qty"
                  type="number"
                  min={1}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-2 py-2 text-xs font-mono text-white"
                />
              </div>
              <div className="col-span-3">
                <button
                  type="button"
                  onClick={addDishToOrder}
                  className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-[#8157FF] px-2.5 py-2 text-xs font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
            </div>

            <div className="rounded-lg bg-[#090B18] p-3 space-y-1.5 text-xs">
              {draftItems.length === 0 ? (
                <p className="text-[#9296AD] text-center py-2">Add dishes for Table {selectedTable}.</p>
              ) : (
                draftItems.map((it, i) => (
                  <div key={i} className="flex justify-between">
                    <span className="text-white">{it.quantity}× {it.name}</span>
                    <span className="font-mono tabular-nums text-white">{formatINR(it.quantity * it.price)}</span>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSubmitOrder}>
              <button
                type="submit"
                disabled={saving || draftItems.length === 0}
                className="w-full rounded-lg bg-[#32C997] px-4 py-2 text-xs font-semibold text-[#090B18] disabled:opacity-50"
              >
                {saving ? 'Sending KOT...' : `Send Table ${selectedTable} Order to Kitchen`}
              </button>
            </form>
          </div>

          {/* Active Kitchen Queue */}
          <div className="lg:col-span-7 rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-white">Kitchen Order Tickets (KOT)</h2>
            <div className="space-y-3">
              {orders.length === 0 ? (
                <p className="text-xs text-[#9296AD]">No active kitchen orders yet.</p>
              ) : (
                orders.map((o) => (
                  <div key={o.id} className="rounded-lg border border-[#202442] bg-[#171A30] p-4 text-xs space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-sm font-bold text-white">
                        Table {o.tableNumber} · {formatINR(o.totalAmount)}
                      </span>
                      <span className="uppercase font-semibold text-[#A78BFA]">
                        {o.kitchenStatus} · {o.paymentStatus}
                      </span>
                    </div>
                    <p className="text-[#9296AD]">
                      {o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {(['pending', 'preparing', 'ready', 'served'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => handleStatusChange(o.id, st)}
                          className={`rounded px-2.5 py-1 text-[11px] capitalize ${
                            o.kitchenStatus === st
                              ? 'bg-[#8157FF] text-white'
                              : 'border border-[#242847] text-[#9296AD] hover:text-white'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                      {o.paymentStatus !== 'paid' && (
                        <button
                          type="button"
                          onClick={() => handleSettleBill(o.id)}
                          className="ml-auto rounded bg-[#32C997] px-3 py-1 text-[11px] font-semibold text-[#090B18]"
                        >
                          Settle Bill &amp; Free Table
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
