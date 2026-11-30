import React, { useCallback, useEffect, useState } from 'react';
import { FileText, Volume2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { InvoiceModal } from '../components/InvoiceModal';
import { PageVoiceTextBar } from '../components/PageVoiceTextBar';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { formatINR } from '../utils/businessRules';
import { useVoiceEngine } from '../voice/useVoiceEngine';
import type { Sale } from '../types/index';

export function InvoicesPage() {
  const { activeBusiness, language, dataVersion } = useApp();
  const { speak } = useVoiceEngine(language);
  const [sales, setSales] = useState<Sale[]>([]);
  const [selected, setSelected] = useState<Sale | null>(null);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    if (!activeBusiness?.id) return;
    const res = await api.getSales(activeBusiness.id);
    setSales(res.sales);
  }, [activeBusiness?.id]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const filtered = sales.filter(
    (s) =>
      !search.trim() ||
      s.invoiceNo.toLowerCase().includes(search.toLowerCase()) ||
      (s.customerName || '').toLowerCase().includes(search.toLowerCase()),
  );

  const handleLocalCommand = async (text: string) => {
    const lower = text.toLowerCase();
    if (/\b(open|kholo|print)\b/i.test(lower) && /\b(invoice|receipt|rasid|latest|vv-)\b/i.test(lower)) {
      const invMatch = text.match(/\b(VV-\d+)\b/i);
      let target: Sale | undefined;
      if (invMatch) {
        target = sales.find((s) => s.invoiceNo.toUpperCase() === invMatch[1].toUpperCase());
      } else {
        target = sales.find((s) =>
          (s.customerName || '')
            .toLowerCase()
            .split(/\s+/)
            .some((part) => part.length >= 3 && lower.includes(part)),
        );
      }
      if (!target && /\b(latest|last|recent)\b/i.test(lower)) {
        target = sales[0];
      }
      if (target) {
        setSelected(target);
        return {
          handled: true,
          message: `Opened invoice ${target.invoiceNo} for ${target.customerName} (${formatINR(target.totalAmount)}).`,
        };
      }
    }
    return null;
  };

  return (
    <AppShell title="Invoices & Printable Receipts" onSearchChange={setSearch} searchValue={search}>
      <div className="space-y-6">
        <PageVoiceTextBar
          title="Invoices"
          placeholder="Speak or type e.g. 'Open latest invoice' or 'Ramesh ka invoice dikhao'"
          quickPrompts={[
            'Open latest invoice',
            'Ramesh ka invoice dikhao',
            'Aaj ki total sales kitni hui?',
          ]}
          onLocalCommand={handleLocalCommand}
          onResponse={(res) => {
            if (res.intent === 'QUERY_INVOICES' && res.data?.matchedSale) {
              setSelected(res.data.matchedSale as Sale);
            }
          }}
        />
        <div className="rounded-xl border border-[#242847] bg-[#12152B] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-white">Issued Tax Invoices</h2>
            <p className="text-xs text-[#9296AD]">Click any invoice to preview or export as printable PDF</p>
          </div>
          <span className="font-mono text-xs text-[#9296AD] tabular-nums">{filtered.length} invoices</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#202442] text-[#9296AD]">
                <th className="py-2 font-medium">Invoice No</th>
                <th className="py-2 font-medium">Date</th>
                <th className="py-2 font-medium">Customer</th>
                <th className="py-2 font-medium">Items</th>
                <th className="py-2 text-right font-medium">Tax</th>
                <th className="py-2 text-right font-medium">Total</th>
                <th className="py-2 text-right font-medium">Print / PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#202442]">
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-[#171A30]/60">
                  <td className="py-2.5 font-mono font-semibold text-white">{s.invoiceNo}</td>
                  <td className="py-2.5 font-mono text-[#9296AD]">
                    {new Date(s.createdAt).toLocaleDateString('en-IN')}
                  </td>
                  <td className="py-2.5 text-white">{s.customerName}</td>
                  <td className="py-2.5 text-[#9296AD]">{s.items.length} line(s)</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-[#9296AD]">
                    {formatINR(s.taxAmount)}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-white">
                    {formatINR(s.totalAmount)}
                  </td>
                  <td className="py-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Hear invoice ${s.invoiceNo}`}
                        onClick={() =>
                          speak(`Invoice ${s.invoiceNo} for ${s.customerName}, total ${formatINR(s.totalAmount)}, status ${s.paymentStatus}.`)
                        }
                        className="rounded-lg border border-[#242847] p-1.5 text-[#9296AD] hover:text-white"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelected(s)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#8157FF]/20 border border-[#8157FF]/40 px-3 py-1 text-xs font-medium text-[#A78BFA] hover:text-white"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Open Receipt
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

      <InvoiceModal sale={selected} business={activeBusiness} onClose={() => setSelected(null)} />
    </AppShell>
  );
}
