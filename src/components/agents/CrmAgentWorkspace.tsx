import React, { useEffect, useState } from 'react';
import { Check, Copy, MessageSquare, Volume2 } from 'lucide-react';
import { formatINR } from '../../utils/businessRules';
import type { Customer } from '../../types/index';

interface CrmAgentWorkspaceProps {
  businessName: string;
  customers: Customer[];
  voiceDraftedMessage?: string | null;
  voiceSelectedCustomer?: Customer | null;
  onDraftForCustomer: (cmd: string) => void;
  onSpeak: (text: string) => void;
}

export function CrmAgentWorkspace({
  businessName,
  customers,
  voiceDraftedMessage,
  voiceSelectedCustomer,
  onDraftForCustomer,
  onSpeak,
}: CrmAgentWorkspaceProps) {
  const [segment, setSegment] = useState<'all' | 'vip' | 'regular' | 'at_risk'>('all');
  const [selectedId, setSelectedId] = useState<string>('');
  const [draftText, setDraftText] = useState('');
  const [copied, setCopied] = useState(false);

  const filtered =
    segment === 'all' ? customers : customers.filter((c) => c.segment === segment);

  const activeCustomer =
    customers.find((c) => c.id === selectedId) ||
    voiceSelectedCustomer ||
    filtered[0] ||
    customers[0] ||
    null;

  useEffect(() => {
    if (voiceDraftedMessage) {
      setDraftText(voiceDraftedMessage);
    }
  }, [voiceDraftedMessage]);

  useEffect(() => {
    if (!voiceDraftedMessage && activeCustomer && !draftText) {
      setDraftText(
        activeCustomer.outstandingBalance > 0
          ? `Namaste ${activeCustomer.name} ji, ${businessName} ki taraf se vinamra yaad-dilaani: aapka ${formatINR(activeCustomer.outstandingBalance)} udhaar balance pending hai. Kripya suvidha anusaar UPI ya cash se settle karein. Dhanyavaad!`
          : `Namaste ${activeCustomer.name} ji! ${businessName} mein aane ke liye dhanyavaad. Aapka account clear hai — naye arrivals ke liye store zaroor visit karein.`,
      );
    }
  }, [activeCustomer, businessName, draftText, voiceDraftedMessage]);

  const handleCopy = () => {
    if (!draftText) return;
    navigator.clipboard.writeText(draftText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Customer Segmentation List */}
      <div className="xl:col-span-6 rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">Customer Segments</h3>
            <p className="text-xs text-[#9296AD]">Select any customer to draft a spoken or WhatsApp message</p>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-[#090B18] p-1 border border-[#23284A]">
            {(['all', 'vip', 'regular', 'at_risk'] as const).map((seg) => (
              <button
                key={seg}
                type="button"
                onClick={() => setSegment(seg)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                  segment === seg
                    ? 'bg-[#8157FF] text-white'
                    : 'text-[#9296AD] hover:text-white'
                }`}
              >
                {seg.replace('_', '-')}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[#202442] max-h-[420px] overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#9296AD]">No customers in this segment.</p>
          ) : (
            filtered.map((c) => {
              const isSelected = activeCustomer?.id === c.id;
              return (
                <div
                  key={c.id}
                  className={`py-3 px-2 flex items-center justify-between gap-3 rounded-lg transition-colors ${
                    isSelected ? 'bg-[#171C3B]' : 'hover:bg-[#141833]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(c.id);
                      onDraftForCustomer(`${c.name} ke liye message draft karo`);
                    }}
                    className="text-left min-w-0 flex-1"
                  >
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-white truncate">{c.name}</span>
                      <span className="text-[#9296AD]">·</span>
                      <span className="text-[11px] uppercase text-[#A78BFA]">{c.segment.replace('_', ' ')}</span>
                    </div>
                    <p className="text-[11px] text-[#9296AD] mt-0.5 tabular-nums">
                      Spent {formatINR(c.totalSpent)} · Due {formatINR(c.outstandingBalance)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(c.id);
                      onDraftForCustomer(`${c.name} ke liye payment reminder message banao`);
                    }}
                    className="rounded-md border border-[#23284A] bg-[#090B18] px-2.5 py-1 text-[11px] font-medium text-[#D6B46A] hover:border-[#D6B46A]/60 whitespace-nowrap shrink-0"
                  >
                    Draft Reminder
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Live WhatsApp & Spoken Message Composer */}
      <div className="xl:col-span-6 rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">WhatsApp &amp; Voice Message Studio</h3>
            <p className="text-xs text-[#9296AD]">
              {activeCustomer ? `Recipient: ${activeCustomer.name} (${activeCustomer.phone || 'Phone not set'})` : 'Select a customer'}
            </p>
          </div>
          {draftText && (
            <button
              type="button"
              onClick={() => onSpeak(draftText)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#23284A] bg-[#090B18] px-3 py-1.5 text-xs font-medium text-[#A78BFA] hover:text-white"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Hear Draft Aloud</span>
            </button>
          )}
        </div>

        <textarea
          rows={6}
          aria-label="WhatsApp message draft"
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          placeholder="Speak a customer name above or pick a customer on the left to generate a WhatsApp message..."
          className="w-full rounded-lg border border-[#23284A] bg-[#090B18] p-3.5 text-sm text-white leading-relaxed focus:border-[#8157FF] focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              disabled={!draftText}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#32C997] px-4 py-2 text-xs font-semibold text-[#090B18] hover:opacity-90 disabled:opacity-50"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied to Clipboard' : 'Copy WhatsApp Draft'}</span>
            </button>
            {activeCustomer && (
              <button
                type="button"
                onClick={() => onDraftForCustomer(`${activeCustomer.name} ko VIP thank you message draft karo`)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#23284A] bg-[#090B18] px-3 py-2 text-xs font-medium text-[#F5F5FA] hover:border-[#8157FF]/60"
              >
                <MessageSquare className="h-3.5 w-3.5 text-[#A78BFA]" />
                <span>Switch to VIP Thank-You</span>
              </button>
            )}
          </div>
          <span className="text-[11px] font-mono text-[#9296AD] tabular-nums">{draftText.length} chars</span>
        </div>
      </div>
    </div>
  );
}
