import React, { useCallback, useEffect, useState } from 'react';
import { PackagePlus, Volume2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageVoiceTextBar } from '../components/PageVoiceTextBar';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { computeInventoryValue, formatINR } from '../utils/businessRules';
import { useVoiceEngine } from '../voice/useVoiceEngine';
import type { Product } from '../types/index';

export function InventoryPage() {
  const { activeBusiness, language, dataVersion, bumpDataVersion } = useApp();
  const { speak } = useVoiceEngine(language);
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<{ id: string; product_name: string; delta_qty: number; reason: string; created_at: string }[]>([]);
  const [search, setSearch] = useState('');

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Staples');
  const [unit, setUnit] = useState('packet');
  const [costPrice, setCostPrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [stockQty, setStockQty] = useState('');
  const [minStockLevel, setMinStockLevel] = useState('10');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!activeBusiness?.id) return;
    const res = await api.getInventory(activeBusiness.id);
    setProducts(res.products);
    setMovements(res.movements);
  }, [activeBusiness?.id]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const valuation = computeInventoryValue(products);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness || !name.trim()) return;
    setSaving(true);
    try {
      await api.createProduct(activeBusiness.id, {
        name: name.trim(),
        category,
        unit,
        costPrice: Number(costPrice || 0),
        sellingPrice: Number(sellingPrice || 0),
        stockQty: Number(stockQty || 0),
        minStockLevel: Number(minStockLevel || 5),
      });
      setName('');
      setCostPrice('');
      setSellingPrice('');
      setStockQty('');
      bumpDataVersion();
    } finally {
      setSaving(false);
    }
  };

  const handleAdjust = async (productId: string, delta: number) => {
    if (!activeBusiness) return;
    await api.adjustInventory(activeBusiness.id, productId, delta, delta > 0 ? 'restock' : 'shrinkage');
    bumpDataVersion();
  };

  const filtered = products.filter(
    (p) =>
      !search.trim() ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.category.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <AppShell title="Inventory Management" onSearchChange={setSearch} searchValue={search}>
      <div className="space-y-6">
        <PageVoiceTextBar
          title="Inventory"
          placeholder="Speak or type e.g. 'Restock 15 Amul Taaza Milk' or 'Add product Organic Honey price 250 stock 12'"
          quickPrompts={[
            'Restock 15 Amul Taaza Milk',
            'Add product Organic Honey price 250 stock 12',
            'Kaun se items low stock mein hain?',
          ]}
          extraActions={
            <button
              type="button"
              onClick={() =>
                speak(
                  `Total retail inventory value is ${formatINR(valuation.totalRetailValue)} across ${products.length} products, with ${valuation.lowStockCount} low-stock alerts.`,
                )
              }
              className="inline-flex items-center gap-1 rounded-lg border border-[#242847] bg-[#171A30] px-2.5 py-1 text-[11px] font-medium text-[#A78BFA] hover:text-white whitespace-nowrap shrink-0"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Hear Valuation
            </button>
          }
        />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4">
            <p className="text-xs text-[#9296AD]">Total Inventory Cost Value</p>
            <p className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
              {formatINR(valuation.totalCostValue)}
            </p>
          </div>
          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4">
            <p className="text-xs text-[#9296AD]">Total Retail Value</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#32C997] tabular-nums">
              {formatINR(valuation.totalRetailValue)}
            </p>
          </div>
          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4">
            <p className="text-xs text-[#9296AD]">Low-Stock Alerts</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#F06C7A] tabular-nums">
              {valuation.lowStockCount} SKUs
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4 h-fit">
            <div className="flex items-center gap-2">
              <PackagePlus className="h-4 w-4 text-[#8157FF]" />
              <h2 className="text-sm font-semibold text-white">Add Product SKU</h2>
            </div>

            <form onSubmit={handleCreateProduct} className="space-y-3">
              <div>
                <label htmlFor="prod-name" className="block text-xs text-[#9296AD] mb-1">
                  Product Name *
                </label>
                <input
                  id="prod-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Organic Honey 500g"
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-cat" className="block text-xs text-[#9296AD] mb-1">
                    Category
                  </label>
                  <input
                    id="prod-cat"
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="prod-unit" className="block text-xs text-[#9296AD] mb-1">
                    Unit
                  </label>
                  <input
                    id="prod-unit"
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-cost" className="block text-xs text-[#9296AD] mb-1">
                    Cost Price (₹)
                  </label>
                  <input
                    id="prod-cost"
                    type="number"
                    min={0}
                    required
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label htmlFor="prod-sell" className="block text-xs text-[#9296AD] mb-1">
                    Selling Price (₹)
                  </label>
                  <input
                    id="prod-sell"
                    type="number"
                    min={0}
                    required
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-qty" className="block text-xs text-[#9296AD] mb-1">
                    Opening Stock
                  </label>
                  <input
                    id="prod-qty"
                    type="number"
                    min={0}
                    required
                    value={stockQty}
                    onChange={(e) => setStockQty(e.target.value)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label htmlFor="prod-min" className="block text-xs text-[#9296AD] mb-1">
                    Min Alert Level
                  </label>
                  <input
                    id="prod-min"
                    type="number"
                    min={0}
                    required
                    value={minStockLevel}
                    onChange={(e) => setMinStockLevel(e.target.value)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-lg bg-[#8157FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E44F2]"
              >
                {saving ? 'Adding...' : 'Add Product'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 space-y-6">
            <div className="rounded-xl border border-[#242847] bg-[#12152B] p-5">
              <h2 className="text-sm font-semibold text-white mb-4">Stock Catalogue</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#202442] text-[#9296AD]">
                      <th className="py-2 font-medium">Product</th>
                      <th className="py-2 font-medium">Category</th>
                      <th className="py-2 text-right font-medium">Sell Price</th>
                      <th className="py-2 text-right font-medium">Stock</th>
                      <th className="py-2 text-right font-medium">Adjust</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#202442]">
                    {filtered.map((p) => {
                      const isLow = p.stockQty <= p.minStockLevel;
                      return (
                        <tr key={p.id} className="hover:bg-[#171A30]/60">
                          <td className="py-2.5">
                            <p className="font-medium text-white">{p.name}</p>
                            <p className="text-[11px] font-mono text-[#9296AD]">{p.sku}</p>
                          </td>
                          <td className="py-2.5 text-[#9296AD]">{p.category}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums text-white">
                            {formatINR(p.sellingPrice)}
                          </td>
                          <td
                            className={`py-2.5 text-right font-mono tabular-nums font-semibold ${
                              isLow ? 'text-[#F06C7A]' : 'text-[#32C997]'
                            }`}
                          >
                            {p.stockQty} {p.unit}
                            {isLow ? ` (Min ${p.minStockLevel})` : ''}
                          </td>
                          <td className="py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleAdjust(p.id, 10)}
                                className="rounded border border-[#242847] px-2 py-1 text-[11px] text-[#32C997] hover:bg-[#171A30]"
                              >
                                +10
                              </button>
                              <button
                                type="button"
                                disabled={p.stockQty < 1}
                                onClick={() => handleAdjust(p.id, -1)}
                                className="rounded border border-[#242847] px-2 py-1 text-[11px] text-[#9296AD] hover:text-white disabled:opacity-40"
                              >
                                -1
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-[#242847] bg-[#12152B] p-5">
              <h2 className="text-sm font-semibold text-white mb-3">Recent Stock Movements</h2>
              <div className="space-y-2 text-xs">
                {movements.slice(0, 6).map((m) => (
                  <div key={m.id} className="flex items-center justify-between rounded-lg bg-[#171A30] px-3 py-2">
                    <span className="text-white">
                      {m.product_name} · <span className="text-[#9296AD] capitalize">{m.reason.replace('_', ' ')}</span>
                    </span>
                    <span
                      className={`font-mono tabular-nums font-semibold ${
                        m.delta_qty > 0 ? 'text-[#32C997]' : 'text-[#F3B64A]'
                      }`}
                    >
                      {m.delta_qty > 0 ? '+' : ''}
                      {m.delta_qty}
                    </span>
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
