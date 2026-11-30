import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Copy, ExternalLink, MessageSquare, Mic, MicOff, Square, Volume2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageVoiceTextBar } from '../components/PageVoiceTextBar';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { formatINR } from '../utils/businessRules';
import { useVoiceEngine } from '../voice/useVoiceEngine';
import type { Customer, PurchaseOrder } from '../types/index';

type DraftLang = 'hinglish' | 'hi-IN' | 'en-IN' | 'mr-IN' | 'ta-IN' | 'gu-IN' | 'bn-IN';

export function WhatsAppAssistantPage() {
  const { activeBusiness } = useApp();
  const [params] = useSearchParams();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [mode, setMode] = useState<'customer_reminder' | 'supplier_order'>('customer_reminder');
  const [selectedCustomerId, setSelectedCustomerId] = useState(params.get('customerId') || '');
  const [selectedPoId, setSelectedPoId] = useState(params.get('poId') || '');
  const [draftLang, setDraftLang] = useState<DraftLang>('hinglish');
  const [messageText, setMessageText] = useState('');
  const [copied, setCopied] = useState(false);
  const skipNextAutoTemplateRef = useRef(false);

  const {
    isListening: isDictating,
    isSpeaking,
    micError: dictateError,
    startListening: startDictate,
    stopListening: stopDictate,
    speak,
    stopSpeaking,
  } = useVoiceEngine(draftLang, (dictated) => {
    setMessageText((prev) => (prev.trim() ? `${prev.trim()} ${dictated}` : dictated));
  });

  const load = useCallback(async () => {
    if (!activeBusiness?.id) return;
    const [custRes, supRes] = await Promise.all([
      api.getCustomers(activeBusiness.id),
      api.getSuppliers(activeBusiness.id),
    ]);
    const dueCusts = custRes.customers.filter((c) => c.outstandingBalance > 0);
    setCustomers(dueCusts.length > 0 ? dueCusts : custRes.customers);
    setOrders(supRes.purchaseOrders);

    if (params.get('poId')) {
      setMode('supplier_order');
      setSelectedPoId(params.get('poId')!);
    } else if (!selectedCustomerId && (dueCusts[0] || custRes.customers[0])) {
      setSelectedCustomerId((dueCusts[0] || custRes.customers[0]).id);
    }
    if (!selectedPoId && supRes.purchaseOrders[0]) {
      setSelectedPoId(supRes.purchaseOrders[0].id);
    }
  }, [activeBusiness?.id, params, selectedCustomerId, selectedPoId]);

  useEffect(() => {
    load();
  }, [load]);

  // Build authentic preview message
  useEffect(() => {
    if (!activeBusiness) return;
    if (skipNextAutoTemplateRef.current) {
      skipNextAutoTemplateRef.current = false;
      return;
    }
    if (mode === 'customer_reminder') {
      const cust = customers.find((c) => c.id === selectedCustomerId);
      if (!cust) return;
      const amt = formatINR(cust.outstandingBalance);
      const templates: Record<DraftLang, string> = {
        hinglish: `Namaste ${cust.name} ji, ${activeBusiness.name} se ek polite reminder hai ki aapka ${amt} ka udhaar balance pending hai. Kripya suvidha anusar UPI ya cash se payment clear kar dein. Dhanyavaad!`,
        'hi-IN': `नमस्ते ${cust.name} जी, ${activeBusiness.name} की ओर से विनम्र निवेदन है कि आपका ${amt} का बकाया भुगतान शेष है। कृपया अपनी सुविधा के अनुसार भुगतान करें। धन्यवाद!`,
        'en-IN': `Hello ${cust.name}, this is a polite payment reminder from ${activeBusiness.name}. Your current pending balance is ${amt}. Please settle via UPI or cash at your convenience. Thank you!`,
        'mr-IN': `नमस्कार ${cust.name}, ${activeBusiness.name} कडून विनंती आहे की तुमची ${amt} उधार रक्कम बाकी आहे. कृपया सोयीनुसार पेमेंट करावे. धन्यवाद!`,
        'ta-IN': `வணக்கம் ${cust.name}, ${activeBusiness.name} சார்பாக நினைவூட்டல்: உங்கள் நிலுவைத் தொகை ${amt} உள்ளது. வசதிக்கேற்ப செலுத்தவும். நன்றி!`,
        'gu-IN': `નમસ્તે ${cust.name} જી, ${activeBusiness.name} તરફથી વિનંતી છે કે તમારું ${amt} બાકી છે. કૃપા કરીને સગવડ મુજબ ચૂકવણી કરો. આભાર!`,
        'bn-IN': `নমস্কার ${cust.name}, ${activeBusiness.name} থেকে একটি বিনীত রিমাইন্ডার: আপনার ${amt} টাকা বাকি আছে। অনুগ্রহ করে সুবিধামতো পরিশোধ করুন। ধন্যবাদ!`,
      };
      setMessageText(templates[draftLang]);
    } else {
      const po = orders.find((o) => o.id === selectedPoId);
      if (!po) return;
      setMessageText(
        po.whatsappDraft ||
          `Namaste ${po.supplierName} ji, ${activeBusiness.name} order: ${po.items
            .map((i) => `${i.quantity}× ${i.name}`)
            .join(', ')}. Total est. ${formatINR(po.totalAmount)}.`,
      );
    }
  }, [activeBusiness, customers, draftLang, mode, orders, selectedCustomerId, selectedPoId]);

  const activePhone =
    mode === 'customer_reminder'
      ? customers.find((c) => c.id === selectedCustomerId)?.phone || ''
      : orders.find((o) => o.id === selectedPoId)?.supplierPhone || '';

  const sanitizedDigits = activePhone.replace(/\D/g, '');
  const waUrl = `https://wa.me/${sanitizedDigits || '919811045210'}?text=${encodeURIComponent(messageText)}`;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(messageText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleLocalCommand = async (text: string) => {
    const lower = text.toLowerCase();
    if (/\b(read|hear|sunao|speak)\b/i.test(lower) && /\b(message|draft|preview)\b/i.test(lower)) {
      speak(messageText || 'Message preview is currently empty.');
      return { handled: true, message: 'Reading current WhatsApp draft aloud.', speakText: messageText };
    }
    if (/\bcopy\b/i.test(lower) && /\b(message|draft)\b/i.test(lower)) {
      await handleCopy();
      return { handled: true, message: 'Copied WhatsApp draft to clipboard.' };
    }
    if (/\b(switch|open|show)\b/i.test(lower) && /\bsupplier\b/i.test(lower)) {
      setMode('supplier_order');
      return { handled: true, message: 'Switched to Supplier PO Draft mode.' };
    }
    if (/\b(switch|open|show)\b/i.test(lower) && /\b(customer|udhaar|reminder)\b/i.test(lower) && !/\bdraft\b/i.test(lower)) {
      setMode('customer_reminder');
      return { handled: true, message: 'Switched to Customer Udhaar Reminder mode.' };
    }
    return null;
  };

  return (
    <AppShell title="WhatsApp Reminder & Supplier Assistant">
      <div className="space-y-6">
        <PageVoiceTextBar
          title="WhatsApp Assistant"
          placeholder="Speak or type e.g. 'Draft WhatsApp reminder for Ramesh' or 'Switch to supplier PO draft'"
          quickPrompts={[
            'Draft WhatsApp reminder for Ramesh',
            'Thank you VIP message for Priya',
            'Read current message aloud',
          ]}
          onLocalCommand={handleLocalCommand}
          onResponse={(res) => {
            if (res.intent === 'DRAFT_WHATSAPP' && res.data?.whatsappDraft) {
              skipNextAutoTemplateRef.current = true;
              setMode('customer_reminder');
              const matchedCust = res.data.customer as Customer | null;
              if (matchedCust?.id) setSelectedCustomerId(matchedCust.id);
              setMessageText(String(res.data.whatsappDraft));
            } else if (res.intent === 'MULTI_AGENT_REORDER_DRAFT' && res.data?.whatsappDraft) {
              skipNextAutoTemplateRef.current = true;
              setMode('supplier_order');
              setMessageText(String(res.data.whatsappDraft));
            }
          }}
        />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4">
          <div className="flex rounded-lg border border-[#242847] bg-[#090B18] p-1">
            <button
              type="button"
              onClick={() => setMode('customer_reminder')}
              className={`flex-1 rounded-md py-1.5 text-xs font-medium ${
                mode === 'customer_reminder' ? 'bg-[#8157FF] text-white' : 'text-[#9296AD]'
              }`}
            >
              Udhaar Reminder
            </button>
            <button
              type="button"
              onClick={() => setMode('supplier_order')}
              className={`flex-1 rounded-md py-1.5 text-xs font-medium ${
                mode === 'supplier_order' ? 'bg-[#8157FF] text-white' : 'text-[#9296AD]'
              }`}
            >
              Supplier PO Draft
            </button>
          </div>

          {mode === 'customer_reminder' ? (
            <>
              <div>
                <label htmlFor="wa-cust" className="block text-xs text-[#9296AD] mb-1">
                  Select Customer
                </label>
                <select
                  id="wa-cust"
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Due: {formatINR(c.outstandingBalance)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="wa-lang" className="block text-xs text-[#9296AD] mb-1">
                  Reminder Language
                </label>
                <select
                  id="wa-lang"
                  value={draftLang}
                  onChange={(e) => setDraftLang(e.target.value as DraftLang)}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                >
                  <option value="hinglish">Hinglish</option>
                  <option value="hi-IN">Hindi (हिन्दी)</option>
                  <option value="en-IN">English</option>
                  <option value="mr-IN">Marathi (मराठी)</option>
                  <option value="ta-IN">Tamil (தமிழ்)</option>
                  <option value="gu-IN">Gujarati (ગુજરાતી)</option>
                  <option value="bn-IN">Bengali (বাংলা)</option>
                </select>
              </div>
            </>
          ) : (
            <div>
              <label htmlFor="wa-po" className="block text-xs text-[#9296AD] mb-1">
                Select Purchase Order Draft
              </label>
              <select
                id="wa-po"
                value={selectedPoId}
                onChange={(e) => setSelectedPoId(e.target.value)}
                className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
              >
                {orders.map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.supplierName} — {formatINR(po.totalAmount)} ({po.status})
                  </option>
                ))}
              </select>
            </div>
          )}

          <p className="text-[11px] text-[#9296AD] leading-relaxed">
            Preview and edit the message before opening WhatsApp. VyaparVani uses WhatsApp click-to-chat (`wa.me`) so you retain full control before sending.
          </p>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#32C997]" />
              <h2 className="text-sm font-semibold text-white">Message Preview</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={isDictating ? stopDictate : () => void startDictate()}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                  isDictating
                    ? 'border-[#F06C7A] bg-[#F06C7A]/20 text-[#F06C7A]'
                    : 'border-[#8157FF]/40 bg-[#8157FF]/10 text-[#A78BFA] hover:text-white'
                }`}
              >
                {isDictating ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
                {isDictating ? 'Stop Dictation' : 'Dictate Text'}
              </button>
              <button
                type="button"
                onClick={isSpeaking ? stopSpeaking : () => speak(messageText)}
                disabled={!messageText.trim()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#242847] bg-[#171A30] px-2.5 py-1 text-[11px] font-medium text-[#32C997] hover:border-[#32C997] disabled:opacity-40 whitespace-nowrap"
              >
                {isSpeaking ? <Square className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                {isSpeaking ? 'Stop Audio' : 'Hear Draft'}
              </button>
              <span className="font-mono text-xs text-[#9296AD]">
                Recipient: {activePhone || 'No phone saved'}
              </span>
            </div>
          </div>

          {dictateError && (
            <p className="text-[11px] text-[#F3B64A]">{dictateError}</p>
          )}

          <textarea
            aria-label="WhatsApp message preview"
            rows={6}
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            className="w-full rounded-xl border border-[#242847] bg-[#090B18] p-4 text-sm leading-relaxed text-white focus:border-[#8157FF] focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-3">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-[#32C997] px-4 py-2 text-xs font-semibold text-[#090B18] hover:bg-[#28B284]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open in WhatsApp Click-to-Chat
            </a>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#242847] bg-[#171A30] px-4 py-2 text-xs font-medium text-white hover:border-[#8157FF]"
            >
              <Copy className="h-3.5 w-3.5" />
              {copied ? 'Copied!' : 'Copy Message'}
            </button>
          </div>
        </div>
      </div>
      </div>
    </AppShell>
  );
}
