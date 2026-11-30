import React from 'react';
import { Printer, X } from 'lucide-react';
import type { Business, Sale } from '../types/index';
import { formatINR } from '../utils/businessRules';

interface InvoiceModalProps {
  sale: Sale | null;
  business: Business | null;
  onClose: () => void;
}

export function InvoiceModal({ sale, business, onClose }: InvoiceModalProps) {
  if (!sale) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Invoice ${sale.invoiceNo}`}
    >
      <div className="print-only-surface w-full max-w-xl rounded-2xl border border-[#242847] bg-[#14172C] p-6 text-[#F5F5FA] shadow-2xl">
        <div className="no-print flex items-center justify-between border-b border-[#242847] pb-4 mb-5">
          <h3 className="text-base font-semibold">Tax Invoice & Receipt</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#8157FF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6E44F2]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice preview"
              className="rounded-lg border border-[#242847] p-1.5 text-[#9296AD] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-5 text-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold">{business?.name || 'VyaparVani Store'}</h2>
              <p className="text-xs text-[#9296AD]">{business?.address || 'India'}</p>
              <p className="text-xs text-[#9296AD]">
                {business?.phone} {business?.gstin ? `· GSTIN: ${business.gstin}` : ''}
              </p>
            </div>
            <div className="text-right font-mono tabular-nums">
              <p className="text-xs text-[#9296AD]">Invoice No</p>
              <p className="text-base font-semibold">{sale.invoiceNo}</p>
              <p className="text-xs text-[#9296AD]">
                {new Date(sale.createdAt).toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })}
              </p>
            </div>
          </div>

          <div className="border-y border-[#242847] py-3 flex justify-between text-xs">
            <div>
              <span className="text-[#9296AD]">Billed To: </span>
              <span className="font-semibold">{sale.customerName || 'Walk-in Customer'}</span>
            </div>
            <div>
              <span className="text-[#9296AD]">Status: </span>
              <span className="font-semibold capitalize">{sale.paymentStatus}</span>
            </div>
          </div>

          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#242847] text-[#9296AD]">
                <th className="py-2 font-medium">Item</th>
                <th className="py-2 text-right font-medium">Qty</th>
                <th className="py-2 text-right font-medium">Rate</th>
                <th className="py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#202442] font-mono tabular-nums">
              {sale.items.map((it, i) => (
                <tr key={i}>
                  <td className="py-2 font-sans">{it.productName}</td>
                  <td className="py-2 text-right">{it.quantity}</td>
                  <td className="py-2 text-right">{formatINR(it.unitPrice)}</td>
                  <td className="py-2 text-right">{formatINR(it.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="border-t border-[#242847] pt-3 space-y-1.5 text-xs font-mono tabular-nums">
            <div className="flex justify-between">
              <span className="font-sans text-[#9296AD]">Subtotal</span>
              <span>{formatINR(sale.subtotal)}</span>
            </div>
            {sale.discount > 0 && (
              <div className="flex justify-between">
                <span className="font-sans text-[#9296AD]">Discount</span>
                <span>-{formatINR(sale.discount)}</span>
              </div>
            )}
            {sale.taxAmount > 0 && (
              <div className="flex justify-between">
                <span className="font-sans text-[#9296AD]">Tax / GST</span>
                <span>{formatINR(sale.taxAmount)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-[#242847] pt-2 text-sm font-bold">
              <span className="font-sans">Grand Total</span>
              <span>{formatINR(sale.totalAmount)}</span>
            </div>
            <div className="pt-2 text-[#9296AD] font-sans">
              Payment Split: Cash {formatINR(sale.payments.cash)} · UPI {formatINR(sale.payments.upi)} · Card {formatINR(sale.payments.card)} · Udhaar {formatINR(sale.payments.credit)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
