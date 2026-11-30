import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  ChefHat,
  Layers,
  Mic,
  ShieldCheck,
  Shirt,
  Store,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

const SEVEN_AGENT_CARDS = [
  { name: 'Vani Voice Agent', role: 'Multilingual speech recognition, intent & entity extraction' },
  { name: 'Vyapar Sales Agent', role: 'GST billing, split Cash/UPI/Card validation & invoices' },
  { name: 'Udhar Credit Agent', role: 'Customer credit ledgers, repayments & overdue alerts' },
  { name: 'Stock Intelligence Agent', role: 'Real-time inventory tracking & sales-velocity reorders' },
  { name: 'Finance Intelligence Agent', role: 'Profit calculation, expenses & payment reconciliation' },
  { name: 'Customer Relationship Agent', role: 'Segmentation & regional WhatsApp reminder drafting' },
  { name: 'Business Strategy Agent', role: 'Multi-agent coordination & data-grounded Copilot brief' },
];

const BUSINESS_MODES = [
  { icon: Store, title: 'Kirana & General Stores', detail: 'Fast barcode-free voice billing, udhaar khata & daily milk/staples reorder alerts.' },
  { icon: Shirt, title: 'Boutiques & Apparel', detail: 'Size & color variants, customer measurements, and tailoring alteration tracking.' },
  { icon: ChefHat, title: 'Restaurants & Cafes', detail: 'Table floor grid, Kitchen Order Tickets (KOT), and instant table settlement.' },
  { icon: Layers, title: 'Wholesale, Retail & Services', detail: 'Supplier purchase orders, split payments, GST receipts & CSV audit exports.' },
];

export function LandingPage() {
  const { user } = useApp();
  const navigate = useNavigate();

  const handleEnterWorkspace = () => {
    navigate(user ? '/app' : '/auth');
  };

  return (
    <div className="min-h-screen bg-[#090B18] text-[#F5F5FA]">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-[#202442] bg-[#090B18]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#F5F5FA] whitespace-nowrap shrink-0"
          >
            VyaparVani
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#9296AD]">
            <a href="#capabilities" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Voice OS
            </a>
            <a href="#agents" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Seven Agents
            </a>
            <a href="#modes" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Business Modes
            </a>
            <a href="#reliability" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Offline & Security
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleEnterWorkspace}
              className="rounded-lg bg-[#8157FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E44F2] transition-colors whitespace-nowrap shrink-0"
            >
              {user ? 'Open Workspace' : 'Owner / Staff Sign In'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Split Section */}
      <section id="top" className="mx-auto max-w-7xl px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-xs font-medium text-[#D6B46A]">
              India&apos;s Voice-First AI Operating System for Small Businesses
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.1] text-balance">
              Your Business. Your Voice. Your AI Workforce.
            </h1>
            <p className="text-base leading-relaxed text-[#9296AD] max-w-xl">
              Speak naturally in Hindi, Hinglish, English, or regional languages to record udhaar credit, bill split UPI and cash sales, track inventory, and coordinate seven specialist AI agents with full confirmation before every financial save.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleEnterWorkspace}
                className="inline-flex items-center gap-2 rounded-lg bg-[#8157FF] px-5 py-3 text-sm font-semibold text-white hover:bg-[#6E44F2] transition-colors whitespace-nowrap"
              >
                <Mic className="h-4 w-4" />
                <span>{user ? 'Open Workspace' : 'Sign In to Business OS'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/auth?mode=register')}
                className="inline-flex items-center gap-2 rounded-lg border border-[#242847] bg-[#12152B] px-5 py-3 text-sm font-semibold text-[#F5F5FA] hover:border-[#8157FF]/50 transition-colors whitespace-nowrap"
              >
                Register New Store
              </button>
            </div>

            <div className="pt-4 border-t border-[#202442] grid grid-cols-3 gap-4 text-xs">
              <div>
                <p className="font-mono text-lg font-bold text-white tabular-nums">7 Agents</p>
                <p className="text-[#9296AD]">Coordinated tool execution</p>
              </div>
              <div>
                <p className="font-mono text-lg font-bold text-[#32C997] tabular-nums">12 Languages</p>
                <p className="text-[#9296AD]">Hindi, Hinglish & regional</p>
              </div>
              <div>
                <p className="font-mono text-lg font-bold text-[#D6B46A] tabular-nums">Offline Ready</p>
                <p className="text-[#9296AD]">Queued idempotent sync</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="relative w-full overflow-hidden rounded-2xl border border-[#242847] bg-[#12152B]">
              <img
                src={`${import.meta.env.BASE_URL}src/assets/images/vyaparvani_hero_command_1796019057013.jpg`}
                alt="VyaparVani voice-first business operating system dashboard over a modern Indian retail store"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover min-h-[320px] lg:min-h-[420px]"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#090B18] via-[#090B18]/75 to-transparent p-6">
                <p className="text-xs font-medium text-[#A78BFA]">
                  Sample Spoken Command · Sharma Kirana &amp; General Store
                </p>
                <p className="mt-1 text-sm font-semibold text-white">
                  &ldquo;Ramesh ne 500 rupaye ka samaan udhaar liya&rdquo; &rarr; Parsed, verified, and queued for confirmation
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Differentiators */}
      <section id="capabilities" className="border-t border-[#202442] bg-[#0D1022] py-16">
        <div className="mx-auto max-w-7xl px-6">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold text-[#A78BFA]">01. Voice-First Operations</p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white text-balance">
              Built for busy shop counters, not desktop spreadsheets
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-xl border border-[#242847] bg-[#14172C] p-6 space-y-3">
              <Mic className="h-5 w-5 text-[#8157FF]" />
              <h3 className="text-base font-semibold text-white">Confirm-Before-Save Safety</h3>
              <p className="text-sm text-[#9296AD] leading-relaxed">
                Voice transcripts never blindly mutate your ledger. Vani extracts customer, amount, and payment mode, displays a structured preview, and writes to SQLite only after approval.
              </p>
            </div>
            <div className="rounded-xl border border-[#242847] bg-[#14172C] p-6 space-y-3">
              <WifiOff className="h-5 w-5 text-[#D6B46A]" />
              <h3 className="text-base font-semibold text-white">Offline-First Transaction Queue</h3>
              <p className="text-sm text-[#9296AD] leading-relaxed">
                Spotty shop Wi-Fi never stops billing. Sales, udhaar entries, and expenses queue locally with unique idempotency keys and sync cleanly without duplicates when online.
              </p>
            </div>
            <div className="rounded-xl border border-[#242847] bg-[#14172C] p-6 space-y-3">
              <ShieldCheck className="h-5 w-5 text-[#32C997]" />
              <h3 className="text-base font-semibold text-white">Zero-Key Deterministic Launch</h3>
              <p className="text-sm text-[#9296AD] leading-relaxed">
                Works out of the box without paid API keys. When Gemini is configured server-side, it enhances complex NLU; otherwise our local SQL-grounded engine handles every workflow.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Seven Specialized AI Agents */}
      <section id="agents" className="border-t border-[#202442] py-16">
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold text-[#A78BFA]">02. Multi-Agent Architecture</p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
                Seven specialized agents collaborating in one orchestrator
              </h2>
            </div>
            <button
              type="button"
              onClick={handleEnterWorkspace}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#A78BFA] hover:text-white whitespace-nowrap"
            >
              <span>Inspect Live Agent Center</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {SEVEN_AGENT_CARDS.map((agent, idx) => (
              <div
                key={agent.name}
                className="rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-2"
              >
                <div className="flex items-center justify-between text-xs text-[#9296AD] font-mono">
                  <span>0{idx + 1}</span>
                  <Bot className="h-4 w-4 text-[#8157FF]" />
                </div>
                <h3 className="text-sm font-semibold text-white">{agent.name}</h3>
                <p className="text-xs text-[#9296AD] leading-relaxed">{agent.role}</p>
              </div>
            ))}
            <div className="rounded-xl border border-[#8157FF]/40 bg-[#8157FF]/10 p-5 flex flex-col justify-between">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#D6B46A]">Orchestrated Collaboration</p>
                <p className="text-xs text-[#F5F5FA] leading-relaxed">
                  Ask &ldquo;Stock kam hai aur supplier ko order bhejne ke liye message bana do&rdquo; and watch Vani, Stock, Finance, CRM, and Strategy agents execute in sequence.
                </p>
              </div>
              <button
                type="button"
                onClick={handleEnterWorkspace}
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white hover:underline"
              >
                Try Multi-Agent Demo <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Multi-Business Modes */}
      <section id="modes" className="border-t border-[#202442] bg-[#0D1022] py-16">
        <div className="mx-auto max-w-7xl px-6">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold text-[#A78BFA]">03. Multi-Business Intelligence</p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
              Switch seamlessly across Kirana, Boutique, Restaurant &amp; Retail modes
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {BUSINESS_MODES.map((m) => {
              const Icon = m.icon;
              return (
                <div key={m.title} className="rounded-xl border border-[#242847] bg-[#14172C] p-5 space-y-3">
                  <Icon className="h-5 w-5 text-[#D6B46A]" />
                  <h3 className="text-sm font-semibold text-white">{m.title}</h3>
                  <p className="text-xs text-[#9296AD] leading-relaxed">{m.detail}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Security & CTA */}
      <section id="reliability" className="border-t border-[#202442] py-16">
        <div className="mx-auto max-w-5xl px-6 text-center space-y-6">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Ready to run your business by voice?
          </h2>
          <div className="flex flex-wrap justify-center gap-6 text-xs text-[#9296AD]">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-[#32C997]" /> Atomic SQLite transactions
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-[#32C997]" /> Business-isolated audit logs
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-[#32C997]" /> GST invoice print &amp; CSV reports
            </span>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={handleEnterWorkspace}
              className="inline-flex items-center gap-2 rounded-lg bg-[#8157FF] px-6 py-3 text-sm font-semibold text-white hover:bg-[#6E44F2]"
            >
              Launch VyaparVani Workspace
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#202442] py-6 px-6 text-center text-xs text-[#9296AD]">
        VyaparVani · Voice-First AI Business Operating System
      </footer>
    </div>
  );
}
