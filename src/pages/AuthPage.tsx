import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Mic,
  MicOff,
  Phone,
  ShieldCheck,
  Sparkles,
  Store,
  User as UserIcon,
  Volume2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import type { BusinessType, LanguageCode } from '../types/index';
import type { VoiceRegStep } from '../utils/voiceRegistrationParser';
import { LANGUAGE_ADAPTERS } from '../voice/languages';
import { useVoiceEngine } from '../voice/useVoiceEngine';

const VOICE_STEPS: { id: VoiceRegStep; label: string; promptHi: string; promptEn: string }[] = [
  {
    id: 'full',
    label: 'Full Voice Intro',
    promptHi: 'Apna naam, dukaan ka naam, role, phone aur email ek saath bolein.',
    promptEn: 'Speak your name, shop name, role, phone, and email in one sentence.',
  },
  {
    id: 'name',
    label: '1. Name',
    promptHi: 'Namaste! Aapka shubh naam kya hai?',
    promptEn: 'Hello! What is your full name?',
  },
  {
    id: 'business',
    label: '2. Shop & Role',
    promptHi: 'Aapki dukaan ka naam, business type aur aapka role kya hai?',
    promptEn: 'What is your business name, category, and your role (owner, manager, staff)?',
  },
  {
    id: 'contact',
    label: '3. Phone & Email',
    promptHi: 'Apna 10-digit phone number aur email address bolein.',
    promptEn: 'Speak your 10-digit mobile number and email address.',
  },
  {
    id: 'password',
    label: '4. Password',
    promptHi: 'Kam se kam 6 akshar ka apna password bolein ya niche type karein.',
    promptEn: 'Speak or type a password with at least 6 characters.',
  },
];

const VOICE_SAMPLE_SCRIPTS = [
  {
    label: 'Hinglish Kirana Owner',
    text: 'Mera naam Rajesh Verma hai, meri dukaan Verma Kirana Store hai, main owner hoon, phone 9811045678, email rajesh at verma dot in',
  },
  {
    label: 'English Restaurant Manager',
    text: 'My name is Priya Nair, manager of Spice Garden Restaurant, phone 9820123456, email priya@spicegarden.in, password Priya123',
  },
];

export function AuthPage() {
  const { loginDemo, loginWithCredentials, registerAccount } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [mode, setMode] = useState<'login' | 'register'>(() => {
    const m = searchParams.get('mode');
    return m === 'register' || m === 'voice-register' ? 'register' : 'login';
  });
  const [voiceRegOpen, setVoiceRegOpen] = useState<boolean>(
    () => searchParams.get('mode') === 'voice-register',
  );
  const [voiceStep, setVoiceStep] = useState<VoiceRegStep>('full');
  const [voiceInput, setVoiceInput] = useState('');
  const [voiceParsing, setVoiceParsing] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const [voiceFilledFields, setVoiceFilledFields] = useState<Set<string>>(() => new Set());
  const [showPassword, setShowPassword] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'owner' | 'manager' | 'staff'>('owner');
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState<BusinessType>('kirana');
  const [language, setLanguage] = useState<LanguageCode>('hinglish');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const paramMode = searchParams.get('mode');
    if (paramMode === 'register') {
      setMode('register');
      setVoiceRegOpen(false);
    } else if (paramMode === 'voice-register') {
      setMode('register');
      setVoiceRegOpen(true);
    } else if (paramMode === 'login') {
      setMode('login');
      setVoiceRegOpen(false);
    }
  }, [searchParams]);

  const applyParsedVoice = useCallback(
    async (transcriptText: string, stepToUse: VoiceRegStep = voiceStep) => {
      const cleaned = transcriptText.trim();
      if (cleaned.length < 2) {
        setError('Please speak or type your details before parsing.');
        return;
      }
      setError(null);
      setVoiceParsing(true);
      try {
        const res = await api.parseVoiceRegistration(cleaned, language, stepToUse);
        const { parsed, spokenText } = res;
        const nextFilled = new Set(voiceFilledFields);

        if (parsed.name) {
          setName(parsed.name);
          nextFilled.add('name');
        }
        if (parsed.phone) {
          setPhone(parsed.phone);
          nextFilled.add('phone');
        }
        if (parsed.role) {
          setRole(parsed.role);
          nextFilled.add('role');
        }
        if (parsed.email) {
          setEmail(parsed.email);
          nextFilled.add('email');
        }
        if (parsed.businessName) {
          setBusinessName(parsed.businessName);
          nextFilled.add('businessName');
        }
        if (parsed.businessType) {
          setBusinessType(parsed.businessType as BusinessType);
          nextFilled.add('businessType');
        }
        if (parsed.language) {
          setLanguage(parsed.language);
          nextFilled.add('language');
        }
        if (parsed.password) {
          setPassword(parsed.password);
          nextFilled.add('password');
        }

        setVoiceFilledFields(nextFilled);
        setVoiceFeedback(spokenText);

        // Advance guided step cleanly if on step-by-step mode
        if (stepToUse === 'name' && parsed.name) setVoiceStep('business');
        else if (stepToUse === 'business' && parsed.businessName) setVoiceStep('contact');
        else if (stepToUse === 'contact' && (parsed.email || parsed.phone)) setVoiceStep('password');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not parse voice registration.');
      } finally {
        setVoiceParsing(false);
      }
    },
    [language, voiceFilledFields, voiceStep],
  );

  const voice = useVoiceEngine(language, (finalTranscript) => {
    setVoiceInput(finalTranscript);
    void applyParsedVoice(finalTranscript, voiceStep);
  });

  useEffect(() => {
    if (voice.isListening && voice.transcript) {
      setVoiceInput(voice.transcript);
    }
  }, [voice.isListening, voice.transcript]);

  const activeStepMeta = VOICE_STEPS.find((s) => s.id === voiceStep) ?? VOICE_STEPS[0];
  const stepPromptText =
    language === 'hi-IN' || language === 'hinglish' ? activeStepMeta.promptHi : activeStepMeta.promptEn;

  const handleOpenVoiceRegister = () => {
    setMode('register');
    setVoiceRegOpen(true);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        await loginWithCredentials(email, password);
        navigate('/app');
      } else {
        await registerAccount({
          name,
          email,
          password,
          phone,
          role,
          businessName,
          businessType,
          language,
        });
        navigate(businessName.trim() ? '/app' : '/onboarding');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleFillDemoCredentials = () => {
    setMode('login');
    setVoiceRegOpen(false);
    setEmail('arjun@vyaparvani.in');
    setPassword('Demo@1234');
    setError(null);
  };

  const handleDemo = async () => {
    setError(null);
    setLoading(true);
    try {
      await loginDemo();
      navigate('/app');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setLoading(false);
    }
  };

  const renderVoiceBadge = (fieldKey: string) =>
    voiceFilledFields.has(fieldKey) ? (
      <span className="ml-1.5 inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#32C997]">
        <CheckCircle2 className="h-3 w-3" /> Voice
      </span>
    ) : null;

  return (
    <div className="min-h-screen bg-[#090B18] text-[#F5F5FA] flex flex-col justify-center p-4 sm:p-6">
      <div className="mx-auto w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Operator Context Panel */}
        <div className="lg:col-span-5 rounded-2xl border border-[#242847] bg-[#101329] p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-lg bg-[#8157FF] flex items-center justify-center font-display font-bold text-white">
                V
              </div>
              <div>
                <p className="font-display text-lg font-bold text-white leading-none">VyaparVani</p>
                <p className="text-xs text-[#D6B46A] mt-1">Voice-First Business OS</p>
              </div>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight text-balance">
              Business Owner &amp; Operator Sign In
            </h1>
            <p className="text-sm text-[#9296AD] leading-relaxed">
              Every store ledger, voice command, udhaar khata, and AI agent workflow is private to the signed-in business operator. Log in with your owner or staff account—or register your store by voice—to begin.
            </p>
          </div>

          <div className="space-y-3 border-t border-[#202442] pt-5 text-xs">
            <div className="flex items-start gap-2.5">
              <Mic className="h-4 w-4 text-[#8157FF] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-white">Voice-First Onboarding &amp; Billing</p>
                <p className="text-[#9296AD]">Speak your name, shop name, phone, and email in Hindi, Hinglish, or English to register with confirmation before saving.</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Bot className="h-4 w-4 text-[#32C997] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-white">Seven Specialized AI Agents</p>
                <p className="text-[#9296AD]">Vani Voice, Sales, Udhar Credit, Stock, Finance, CRM, and Business Strategy agents.</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="h-4 w-4 text-[#D6B46A] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-white">Role &amp; Store Isolation</p>
                <p className="text-[#9296AD]">Kirana, Boutique, Restaurant, Wholesale &amp; Retail data isolated per operator.</p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-[#9296AD] border-t border-[#202442] pt-4">
            <span>Secured SQLite Session</span>
            <Link to="/overview" className="text-[#A78BFA] hover:text-white hover:underline">
              Product Overview
            </Link>
          </div>
        </div>

        {/* Right Login / Register Form */}
        <div className="lg:col-span-7 rounded-2xl border border-[#242847] bg-[#12152B] p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                {mode === 'login'
                  ? 'Sign In to Store Workspace'
                  : voiceRegOpen
                  ? 'Register Store Through Voice'
                  : 'Create Operator & Business Account'}
              </h2>
              <p className="text-xs text-[#9296AD] mt-0.5">
                {mode === 'login'
                  ? 'Enter the email and password of the owner, manager, or staff handling the business'
                  : 'Speak naturally or fill the fields below—confirm details before creating your account'}
              </p>
            </div>
            <div className="flex flex-wrap rounded-lg bg-[#090B18] p-1 border border-[#242847] gap-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setVoiceRegOpen(false);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  mode === 'login' ? 'bg-[#8157FF] text-white' : 'text-[#9296AD] hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setVoiceRegOpen(false);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  mode === 'register' && !voiceRegOpen ? 'bg-[#8157FF] text-white' : 'text-[#9296AD] hover:text-white'
                }`}
              >
                Register Store
              </button>
              <button
                type="button"
                onClick={handleOpenVoiceRegister}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  mode === 'register' && voiceRegOpen
                    ? 'bg-[#32C997] text-[#090B18]'
                    : 'text-[#A78BFA] hover:text-white'
                }`}
              >
                <Mic className="h-3.5 w-3.5" />
                <span>Voice Register</span>
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-[#F06C7A]/40 bg-[#F06C7A]/10 px-3.5 py-2.5 text-xs text-[#F06C7A]"
            >
              {error}
            </div>
          )}

          {/* Voice Registration Assistant Card */}
          {mode === 'register' && voiceRegOpen && (
            <div className="rounded-xl border border-[#8157FF]/40 bg-[#090B18] p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#A78BFA]" />
                  <span className="text-xs font-semibold text-white">Vani Voice Registration Assistant</span>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Voice Registration Language"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                    className="rounded-md border border-[#242847] bg-[#12152B] px-2 py-1 text-[11px] text-white focus:border-[#8157FF] focus:outline-none"
                  >
                    {LANGUAGE_ADAPTERS.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => voice.speak(stepPromptText)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#242847] bg-[#12152B] px-2 py-1 text-[11px] text-[#A78BFA] hover:text-white"
                  >
                    <Volume2 className="h-3 w-3" />
                    <span>Ask Aloud</span>
                  </button>
                </div>
              </div>

              {/* Guided Step Tabs */}
              <div className="flex flex-wrap gap-1.5">
                {VOICE_STEPS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setVoiceStep(st.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      voiceStep === st.id
                        ? 'bg-[#8157FF]/25 border border-[#8157FF] text-white'
                        : 'bg-[#12152B] border border-[#242847] text-[#9296AD] hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <p className="text-xs text-[#D6B46A]">{stepPromptText}</p>

              {/* Mic Control + Transcript Input */}
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => (voice.isListening ? voice.stopListening() : void voice.startListening())}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors shrink-0 ${
                    voice.isListening
                      ? 'bg-[#F06C7A] text-white'
                      : 'bg-[#8157FF] text-white hover:bg-[#6E44F2]'
                  }`}
                >
                  {voice.isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  <span>{voice.isListening ? 'Stop Mic' : 'Speak Now'}</span>
                </button>
                <input
                  type="text"
                  aria-label="Voice Registration Transcript"
                  value={voiceInput}
                  onChange={(e) => setVoiceInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void applyParsedVoice(voiceInput, voiceStep);
                    }
                  }}
                  placeholder="Speak or type: Mera naam Rajesh Verma hai, meri dukaan Verma Kirana Store hai..."
                  className="flex-1 rounded-lg border border-[#242847] bg-[#12152B] px-3 py-2 text-xs text-white placeholder-[#9296AD]/60 focus:border-[#8157FF] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={voiceParsing || !voiceInput.trim()}
                  onClick={() => void applyParsedVoice(voiceInput, voiceStep)}
                  className="rounded-lg border border-[#32C997]/50 bg-[#32C997]/15 px-3 py-2 text-xs font-semibold text-[#32C997] hover:bg-[#32C997]/25 disabled:opacity-50 shrink-0"
                >
                  {voiceParsing ? 'Parsing...' : 'Parse Voice Details'}
                </button>
              </div>

              {voice.isListening && (
                <div className="flex items-center gap-1 h-5 px-1" aria-label="Live microphone meter">
                  {voice.audioLevels.map((lvl, idx) => (
                    <span
                      key={idx}
                      className="w-1 rounded-full bg-[#8157FF] transition-all"
                      style={{ height: `${Math.round(lvl * 18)}px` }}
                    />
                  ))}
                </div>
              )}

              {voice.micError && (
                <p className="text-[11px] text-[#F3B64A]">{voice.micError}</p>
              )}

              {/* Quick Sample Voice Intros */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[#9296AD]">Try voice sample:</span>
                {VOICE_SAMPLE_SCRIPTS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => {
                      setVoiceStep('full');
                      setVoiceInput(s.text);
                      void applyParsedVoice(s.text, 'full');
                    }}
                    className="rounded-md border border-[#242847] bg-[#12152B] px-2 py-1 text-[11px] text-[#A78BFA] hover:border-[#8157FF]/60 hover:text-white"
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {voiceFeedback && (
                <div className="flex items-start justify-between gap-2 rounded-lg border border-[#32C997]/40 bg-[#32C997]/10 px-3 py-2 text-xs text-[#32C997]">
                  <span>{voiceFeedback}</span>
                  <button
                    type="button"
                    onClick={() => voice.speak(voiceFeedback)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-white hover:underline shrink-0"
                  >
                    <Volume2 className="h-3 w-3" /> Hear
                  </button>
                </div>
              )}
            </div>
          )}

          {mode === 'register' && !voiceRegOpen && (
            <button
              type="button"
              onClick={() => setVoiceRegOpen(true)}
              className="w-full flex items-center justify-between rounded-xl border border-[#8157FF]/40 bg-[#8157FF]/10 px-4 py-2.5 text-xs font-semibold text-[#A78BFA] hover:bg-[#8157FF]/20 transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <Mic className="h-4 w-4 text-[#8157FF]" />
                Prefer speaking? Fill your registration details through Vani Voice
              </span>
              <span>Open Voice Assistant</span>
            </button>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label htmlFor="auth-name" className="block text-xs font-medium text-[#9296AD] mb-1">
                    Operator Name {renderVoiceBadge('name')}
                  </label>
                  <div className="relative">
                    <UserIcon className="h-4 w-4 text-[#9296AD] absolute left-3 top-2.5" />
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Rajesh Verma"
                      className="w-full rounded-lg border border-[#242847] bg-[#090B18] pl-9 pr-3 py-2 text-sm text-white focus:border-[#8157FF] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="auth-phone" className="block text-xs font-medium text-[#9296AD] mb-1">
                    Phone Number {renderVoiceBadge('phone')}
                  </label>
                  <div className="relative">
                    <Phone className="h-4 w-4 text-[#9296AD] absolute left-3 top-2.5" />
                    <input
                      id="auth-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98110 00000"
                      className="w-full rounded-lg border border-[#242847] bg-[#090B18] pl-9 pr-3 py-2 text-sm text-white focus:border-[#8157FF] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="auth-role" className="block text-xs font-medium text-[#9296AD] mb-1">
                    Operator Role {renderVoiceBadge('role')}
                  </label>
                  <select
                    id="auth-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'owner' | 'manager' | 'staff')}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-2.5 py-2 text-sm text-white focus:border-[#8157FF] focus:outline-none"
                  >
                    <option value="owner">Business Owner</option>
                    <option value="manager">Store Manager</option>
                    <option value="staff">Cashier / Staff</option>
                  </select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-[#9296AD] mb-1">
                  Email Address {mode === 'register' && renderVoiceBadge('email')}
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-[#9296AD] absolute left-3 top-2.5" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="arjun@vyaparvani.in"
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] pl-9 pr-3 py-2 text-sm text-white focus:border-[#8157FF] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-[#9296AD] mb-1">
                  Password {mode === 'register' && renderVoiceBadge('password')}
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-[#9296AD] absolute left-3 top-2.5" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] pl-9 pr-9 py-2 text-sm text-white focus:border-[#8157FF] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-2.5 text-[#9296AD] hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            {mode === 'register' && (
              <>
                <div>
                  <label htmlFor="auth-biz" className="block text-xs font-medium text-[#9296AD] mb-1">
                    Business / Shop Name {renderVoiceBadge('businessName')}
                  </label>
                  <div className="relative">
                    <Store className="h-4 w-4 text-[#9296AD] absolute left-3 top-2.5" />
                    <input
                      id="auth-biz"
                      type="text"
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="e.g. Verma Provision Store"
                      className="w-full rounded-lg border border-[#242847] bg-[#090B18] pl-9 pr-3 py-2 text-sm text-white focus:border-[#8157FF] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="auth-type" className="block text-xs font-medium text-[#9296AD] mb-1">
                      Business Type {renderVoiceBadge('businessType')}
                    </label>
                    <select
                      id="auth-type"
                      value={businessType}
                      onChange={(e) => setBusinessType(e.target.value as BusinessType)}
                      className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-2.5 py-2 text-xs text-white focus:border-[#8157FF] focus:outline-none"
                    >
                      <option value="kirana">Kirana Store</option>
                      <option value="boutique">Boutique</option>
                      <option value="restaurant">Restaurant / Cafe</option>
                      <option value="wholesale">Wholesale</option>
                      <option value="retail">Retail Shop</option>
                      <option value="service">Service Business</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="auth-lang" className="block text-xs font-medium text-[#9296AD] mb-1">
                      Preferred Voice Language {renderVoiceBadge('language')}
                    </label>
                    <select
                      id="auth-lang"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                      className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-2.5 py-2 text-xs text-white focus:border-[#8157FF] focus:outline-none"
                    >
                      {LANGUAGE_ADAPTERS.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#8157FF] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#6E44F2] transition-colors disabled:opacity-60"
            >
              <span>
                {loading
                  ? mode === 'login'
                    ? 'Signing in...'
                    : 'Creating Workspace...'
                  : mode === 'login'
                  ? 'Sign In to Workspace'
                  : 'Confirm & Create Account'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Demo Owner Credentials Box */}
          <div className="rounded-xl border border-[#242847] bg-[#090B18] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#D6B46A]" />
                <p className="text-xs font-semibold text-[#D6B46A]">Sample Store Owner Account</p>
              </div>
              <span className="font-mono text-[11px] text-[#9296AD]">
                arjun@vyaparvani.in · Demo@1234
              </span>
            </div>
            <p className="text-xs text-[#9296AD]">
              Preloaded with Sharma Kirana, KalaKriti Boutique, and Annapurna Spice Kitchen so you can test voice billing, udhaar, and all seven AI agents right after signing in.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleFillDemoCredentials}
                disabled={loading}
                className="rounded-lg border border-[#242847] bg-[#12152B] px-3 py-1.5 text-xs font-medium text-[#F5F5FA] hover:border-[#8157FF]/60 transition-colors"
              >
                Fill Demo Credentials
              </button>
              <button
                type="button"
                onClick={handleDemo}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#8157FF]/50 bg-[#8157FF]/15 px-3 py-1.5 text-xs font-semibold text-[#A78BFA] hover:bg-[#8157FF]/25 transition-colors"
              >
                <span>Quick Sign In as Arjun Sharma</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
