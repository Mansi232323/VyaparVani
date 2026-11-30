import React from 'react';
import { Mic, Volume2 } from 'lucide-react';
import { formatINR } from '../../utils/businessRules';
import type { CreditEntry, Customer } from '../../types/index';

interface UdharAgentWorkspaceProps {
  customers: Customer[];
  entries: CreditEntry[];
  onTriggerVoiceCommand: (cmd: string) => void;
  onSpeak: (text: string) => void;
}

export function UdharAgentWorkspace({
  customers,
  entries,
  onTriggerVoiceCommand,
  onSpeak,
}: UdharAgentWorkspaceProps) {
  const sortedCredit = [...customers].sort((a, b) => b.outstandingBalance - a.outstandingBalance);
  const activeReceivables = sortedCredit.filter((c) => c.outstandingBalance > 0);
  const totalOutstanding = activeReceivables.reduce((sum, c) => sum + c.outstandingBalance, 0);
  const overLimitCount = activeReceivables.filter((c) => c.outstandingBalance > c.creditLimit).length;

  const speakFullLedgerBrief = () => {
    const top = activeReceivables[0];
    const msg = top
      ? `Kul baaki udhaar ${totalOutstanding} rupaye hai across ${activeReceivables.length} customers. Sabse zyada udhaar ${top.name} ka ${top.outstandingBalance} rupaye hai.`
      : 'Sabhi customer accounts clear hain, koi udhaar baaki nahi hai.';
    onSpeak(msg);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#23284A] bg-[#10142A] p-4">
          <p className="text-xs text-[#9296AD]">Total Udhaar Receivable</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#D6B46A] tabular-nums">
            {formatINR(totalOutstanding)}
          </p>
          <button
            type="button"
            onClick={speakFullLedgerBrief}
            className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#A78BFA] hover:text-white"
          >
            <Volume2 className="h-3 w-3" />
            <span>Speak Khata Summary</span>
          </button>
        </div>

        <div className="rounded-xl border border-[#23284A] bg-[#10142A] p-4">
          <p className="text-xs text-[#9296AD]">Active Credit Accounts</p>
          <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {activeReceivables.length}
          </p>
          <p className="text-[11px] text-[#9296AD] mt-1 tabular-nums">
            Out of {customers.length} total customers
          </p>
        </div>

        <div className="rounded-xl border border-[#23284A] bg-[#10142A] p-4">
          <p className="text-xs text-[#9296AD]">Credit Limit Alerts</p>
          <p className={`mt-1 font-display text-2xl font-bold tabular-nums ${overLimitCount > 0 ? 'text-[#F06C7A]' : 'text-[#32C997]'}`}>
            {overLimitCount}
          </p>
          <p className="text-[11px] text-[#9296AD] mt-1">
            {overLimitCount > 0 ? 'Accounts exceeding set credit limit' : 'All balances within credit limits'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Customer Risk & Balance Table */}
        <div className="xl:col-span-8 rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Customer Credit Risk &amp; Voice Actions</h3>
            <p className="text-xs text-[#9296AD]">
              Hear any customer&apos;s balance aloud or stage a voice credit/repayment entry
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#202442] text-left text-[#9296AD]">
                  <th className="py-2 pr-3 font-medium">Customer</th>
                  <th className="py-2 pr-3 font-medium text-right">Outstanding</th>
                  <th className="py-2 pr-3 font-medium text-right">Limit</th>
                  <th className="py-2 pr-3 font-medium">Utilization</th>
                  <th className="py-2 text-right font-medium">Voice Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202442]">
                {sortedCredit.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-[#9296AD]">
                      No customers added yet. Say &ldquo;Ramesh ne 500 rupaye ka samaan udhaar liya&rdquo; above to create one.
                    </td>
                  </tr>
                ) : (
                  sortedCredit.map((c) => {
                    const ratio = c.creditLimit > 0 ? Math.min(100, Math.round((c.outstandingBalance / c.creditLimit) * 100)) : 0;
                    const over = c.outstandingBalance > c.creditLimit;
                    return (
                      <tr key={c.id} className="hover:bg-[#151935]/60">
                        <td className="py-2.5 pr-3">
                          <p className="font-semibold text-white">{c.name}</p>
                          <p className="text-[11px] text-[#9296AD]">{c.phone || c.segment}</p>
                        </td>
                        <td className={`py-2.5 pr-3 text-right font-mono font-semibold tabular-nums ${over ? 'text-[#F06C7A]' : 'text-[#D6B46A]'}`}>
                          {formatINR(c.outstandingBalance)}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-[#9296AD] tabular-nums">
                          {formatINR(c.creditLimit)}
                        </td>
                        <td className="py-2.5 pr-3 w-28">
                          <div className="h-1.5 w-full rounded-full bg-[#090B18] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${ratio}%`,
                                backgroundColor: over ? '#F06C7A' : ratio > 75 ? '#F3B64A' : '#32C997',
                              }}
                            />
                          </div>
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                onSpeak(`${c.name} ka kul baaki udhaar ${c.outstandingBalance} rupaye hai.`)
                              }
                              aria-label={`Speak ${c.name} balance`}
                              className="rounded-md border border-[#23284A] bg-[#090B18] p-1.5 text-[#A78BFA] hover:text-white"
                            >
                              <Volume2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onTriggerVoiceCommand(`${c.name} ne 500 rupaye cash diye`)
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-[#32C997]/40 bg-[#32C997]/10 px-2 py-1 text-[11px] font-medium text-[#32C997] hover:bg-[#32C997] hover:text-[#090B18]"
                            >
                              <Mic className="h-3 w-3" />
                              <span>Settle ₹500</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Ledger Entries */}
        <div className="xl:col-span-4 rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">Recent Khata Activity</h3>
          <div className="divide-y divide-[#202442]">
            {entries.slice(0, 7).map((e) => (
              <div key={e.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-white truncate">{e.customerName}</p>
                  <p className="text-[11px] text-[#9296AD] truncate">{e.description}</p>
                </div>
                <span
                  className={`font-mono font-semibold tabular-nums whitespace-nowrap ${
                    e.entryType === 'credit_given' ? 'text-[#F06C7A]' : 'text-[#32C997]'
                  }`}
                >
                  {e.entryType === 'credit_given' ? '+' : '-'}
                  {formatINR(e.amount)}
                </span>
              </div>
            ))}
            {entries.length === 0 && (
              <p className="py-6 text-xs text-[#9296AD]">No credit ledger movements yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
