import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, MessageSquare, Truck } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageVoiceTextBar } from '../components/PageVoiceTextBar';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { formatINR } from '../utils/businessRules';
import type { PurchaseOrder, Supplier } from '../types/index';

export function SuppliersPage() {
  const { activeBusiness, dataVersion, bumpDataVersion } = useApp();
  const navigate = useNavigate();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [category, setCategory] = useState('Grains & Staples');
  const [address, setAddress] = useState('');
  const [payable, setPayable] = useState('0');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!activeBusiness?.id) return;
    const res = await api.getSuppliers(activeBusiness.id);
    setSuppliers(res.suppliers);
    setOrders(res.purchaseOrders);
  }, [activeBusiness?.id]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness || !name.trim()) return;
    setSaving(true);
    try {
      await api.createSupplier(activeBusiness.id, {
        name: name.trim(),
        phone: phone.trim(),
        category,
        address: address.trim(),
        outstandingPayable: Number(payable || 0),
      });
      setName('');
      setPhone('');
      setAddress('');
      setPayable('0');
      bumpDataVersion();
    } finally {
      setSaving(false);
    }
  };

  const handleMarkReceived = async (poId: string) => {
    if (!activeBusiness) return;
    await api.updatePurchaseOrderStatus(activeBusiness.id, poId, 'received');
    bumpDataVersion();
  };

  const handleLocalCommand = async (text: string) => {
    const lower = text.toLowerCase();
    if (/\b(mark|receive|received|restock)\b/i.test(lower) && /\b(po|order|latest)\b/i.test(lower)) {
      const pendingPo = orders.find((o) => o.status !== 'received');
      if (!pendingPo) {
        return { handled: true, message: 'All purchase orders are already marked as received.' };
      }
      await handleMarkReceived(pendingPo.id);
      return {
        handled: true,
        message: `Marked PO for ${pendingPo.supplierName} (${formatINR(pendingPo.totalAmount)}) as received and restocked inventory.`,
      };
    }
    if (/\b(preview|open|whatsapp)\b/i.test(lower) && /\b(po|order|latest)\b/i.test(lower) && orders.length > 0) {
      navigate(`/app/whatsapp?poId=${orders[0].id}`);
      return { handled: true, message: `Opening latest PO for ${orders[0].supplierName} in WhatsApp Assistant.` };
    }
    return null;
  };

  return (
    <AppShell title="Suppliers & Purchase Orders">
      <div className="space-y-6">
        <PageVoiceTextBar
          title="Suppliers & POs"
          placeholder="Speak or type e.g. 'Add supplier Sharma Distributors phone 9811002233' or 'Mark latest PO received'"
          quickPrompts={[
            'Add supplier Sharma Distributors phone 9811002233',
            'Stock kam hai aur supplier ko order bhejne ke liye message bana do',
            'Mark latest PO received',
          ]}
          onLocalCommand={handleLocalCommand}
        />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4 h-fit">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-[#8157FF]" />
            <h2 className="text-sm font-semibold text-white">Add Supplier</h2>
          </div>
          <form onSubmit={handleAddSupplier} className="space-y-3">
            <div>
              <label htmlFor="sup-name" className="block text-xs text-[#9296AD] mb-1">
                Supplier / Distributor Name *
              </label>
              <input
                id="sup-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="sup-phone" className="block text-xs text-[#9296AD] mb-1">
                Phone / WhatsApp
              </label>
              <input
                id="sup-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="sup-cat" className="block text-xs text-[#9296AD] mb-1">
                Category
              </label>
              <input
                id="sup-cat"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="sup-pay" className="block text-xs text-[#9296AD] mb-1">
                Opening Payable (₹)
              </label>
              <input
                id="sup-pay"
                type="number"
                min={0}
                value={payable}
                onChange={(e) => setPayable(e.target.value)}
                className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs font-mono text-white"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-[#8157FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E44F2]"
            >
              {saving ? 'Adding...' : 'Save Supplier'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-8 space-y-6">
          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-5">
            <h2 className="text-sm font-semibold text-white mb-4">Registered Suppliers</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {suppliers.map((s) => (
                <div key={s.id} className="rounded-lg bg-[#171A30] p-3.5 text-xs space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-white">{s.name}</span>
                    <span className="font-mono text-[#F3B64A] tabular-nums">
                      Payable: {formatINR(s.outstandingPayable)}
                    </span>
                  </div>
                  <p className="text-[#9296AD]">{s.category} · {s.phone}</p>
                  <p className="text-[#9296AD]">{s.address}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-5">
            <h2 className="text-sm font-semibold text-white mb-4">Purchase Orders</h2>
            {orders.length === 0 ? (
              <p className="text-xs text-[#9296AD]">No purchase orders yet. Create one from Reorder Intel or by voice.</p>
            ) : (
              <div className="space-y-3">
                {orders.map((po) => (
                  <div key={po.id} className="rounded-lg border border-[#202442] bg-[#171A30] p-4 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-white">{po.supplierName}</span>
                        <span className="text-[#9296AD] ml-2">
                          · {po.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-white tabular-nums">
                          {formatINR(po.totalAmount)}
                        </span>
                        <span
                          className={`uppercase font-semibold ${
                            po.status === 'received' ? 'text-[#32C997]' : 'text-[#F3B64A]'
                          }`}
                        >
                          {po.status}
                        </span>
                      </div>
                    </div>
                    {po.whatsappDraft && (
                      <p className="rounded bg-[#090B18] p-2 text-[#9296AD]">{po.whatsappDraft}</p>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {po.status !== 'received' && (
                        <button
                          type="button"
                          onClick={() => handleMarkReceived(po.id)}
                          className="inline-flex items-center gap-1 rounded bg-[#32C997] px-2.5 py-1 text-[11px] font-semibold text-[#090B18]"
                        >
                          <Check className="h-3 w-3" />
                          Mark Received &amp; Restock Inventory
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => navigate(`/app/whatsapp?poId=${po.id}`)}
                        className="inline-flex items-center gap-1 rounded border border-[#242847] px-2.5 py-1 text-[11px] text-[#A78BFA] hover:text-white"
                      >
                        <MessageSquare className="h-3 w-3" />
                        Preview in WhatsApp Assistant
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      </div>
    </AppShell>
  );
}
