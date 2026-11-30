import React, { useEffect, useState } from 'react';
import { Check, Mic, MicOff, Play, RefreshCw, Volume2, VolumeX, X } from 'lucide-react';
import { getLanguageAdapter } from '../voice/languages';
import type { LanguageCode, OrchestratorResponse } from '../types/index';
import type { AgentProfileMeta } from '../utils/agentCatalog';

interface VoiceEngineControls {
  isListening: boolean;
  isSpeaking: boolean;
  transcript: string;
  micError: string | null;
  audioLevels: number[];
  startListening: () => Promise<void> | void;
  stopListening: () => void;
  speak: (text: string, overrideLocale?: string) => void;
  stopSpeaking: () => void;
}

interface VoiceAgentConsoleProps {
  profile: AgentProfileMeta;
  language: LanguageCode;
  voice: VoiceEngineControls;
  autoSpeak: boolean;
  onToggleAutoSpeak: () => void;
  busy: boolean;
  onExecuteVoicePrompt: (prompt: string) => Promise<void> | void;
  onRefreshAudit: () => Promise<void> | void;
  lastSpokenResponse?: string | null;
  pendingOrchestration?: OrchestratorResponse | null;
  onConfirmPending?: () => Promise<void> | void;
  onCancelPending?: () => void;
  statusBanner?: string | null;
  errorBanner?: string | null;
}

export function VoiceAgentConsole({
  profile,
  language,
  voice,
  autoSpeak,
  onToggleAutoSpeak,
  busy,
  onExecuteVoicePrompt,
  onRefreshAudit,
  lastSpokenResponse,
  pendingOrchestration,
  onConfirmPending,
  onCancelPending,
  statusBanner,
  errorBanner,
}: VoiceAgentConsoleProps) {
  const [input, setInput] = useState(profile.sampleCommands[0] || '');
  const adapter = getLanguageAdapter(language);

  useEffect(() => {
    setInput(profile.sampleCommands[0] || '');
  }, [profile.id]);

  useEffect(() => {
    if (voice.isListening && voice.transcript) {
      setInput(voice.transcript);
    }
  }, [voice.isListening, voice.transcript]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || busy) return;
    await onExecuteVoicePrompt(input.trim());
  };

  return (
    <section className="rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#9296AD]">
            <span className="font-mono text-[#D6B46A]">Agent {profile.code}</span>
            <span aria-hidden="true">·</span>
            <span>{profile.specialty}</span>
            <span aria-hidden="true">·</span>
            <span>{adapter.name}</span>
          </div>
          <h2 className="font-display text-lg font-bold text-white text-balance">
            {profile.headline}
          </h2>
          <p className="text-xs text-[#9296AD] max-w-3xl">{profile.description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleAutoSpeak}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
              autoSpeak
                ? 'border-[#8157FF]/60 bg-[#8157FF]/15 text-white'
                : 'border-[#23284A] bg-[#090B18] text-[#9296AD] hover:text-white'
            }`}
          >
            {autoSpeak ? <Volume2 className="h-3.5 w-3.5 text-[#A78BFA]" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span>{autoSpeak ? 'Auto-Speak On' : 'Auto-Speak Off'}</span>
          </button>

          {lastSpokenResponse && (
            <button
              type="button"
              onClick={() => (voice.isSpeaking ? voice.stopSpeaking() : voice.speak(lastSpokenResponse))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#23284A] bg-[#090B18] px-3 py-2 text-xs font-medium text-[#A78BFA] hover:text-white whitespace-nowrap"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>{voice.isSpeaking ? 'Stop Audio' : 'Hear Summary'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void onRefreshAudit()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#23284A] bg-[#090B18] px-3 py-2 text-xs font-medium text-[#F5F5FA] hover:border-[#8157FF]/60 disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            <span>Run Live Audit</span>
          </button>
        </div>
      </div>

      {/* Acoustic Voice Command Strip */}
      <form onSubmit={handleSubmit} className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
        <button
          type="button"
          onClick={() => (voice.isListening ? voice.stopListening() : void voice.startListening())}
          className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors shrink-0 ${
            voice.isListening
              ? 'bg-[#F06C7A] text-white'
              : 'bg-[#8157FF] text-white hover:bg-[#6E44F2]'
          }`}
        >
          {voice.isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          <span>{voice.isListening ? 'Stop Listening' : `Speak to ${profile.shortName}`}</span>
        </button>

        {/* Live Waveform Strip */}
        <div
          aria-label="Voice acoustic meter"
          className="hidden sm:flex items-center gap-0.5 h-9 px-2.5 rounded-lg border border-[#23284A] bg-[#090B18] shrink-0"
        >
          {voice.audioLevels.slice(0, 12).map((lvl, idx) => (
            <span
              key={idx}
              className="w-1 rounded-full transition-all"
              style={{
                height: `${voice.isListening ? Math.max(4, Math.round(lvl * 22)) : 5 + ((idx * 3) % 8)}px`,
                backgroundColor: voice.isListening ? profile.accentHex : '#2D325A',
              }}
            />
          ))}
        </div>

        <input
          type="text"
          aria-label={`Command for ${profile.name}`}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={profile.voicePlaceholder}
          className="flex-1 rounded-lg border border-[#23284A] bg-[#090B18] px-3.5 py-2.5 text-sm text-white placeholder-[#9296AD]/60 focus:border-[#8157FF] focus:outline-none"
        />

        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#8157FF]/60 bg-[#8157FF]/15 px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#8157FF] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Play className="h-3.5 w-3.5" />
          <span>{busy ? 'Processing...' : 'Execute'}</span>
        </button>
      </form>

      {voice.micError && (
        <p className="text-xs text-[#F3B64A]">{voice.micError}</p>
      )}

      {/* Curated Agent Voice Presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-[#9296AD] mr-1">Voice prompts:</span>
        {profile.sampleCommands.map((cmd) => (
          <button
            key={cmd}
            type="button"
            onClick={() => {
              setInput(cmd);
              void onExecuteVoicePrompt(cmd);
            }}
            className="rounded-md border border-[#23284A] bg-[#090B18] px-2.5 py-1 text-[11px] text-[#9296AD] hover:text-white hover:border-[#8157FF]/60 transition-colors text-left"
          >
            {cmd}
          </button>
        ))}
      </div>

      {errorBanner && (
        <div role="alert" className="rounded-lg border border-[#F06C7A]/40 bg-[#F06C7A]/10 px-3.5 py-2.5 text-xs text-[#F06C7A]">
          {errorBanner}
        </div>
      )}

      {statusBanner && (
        <div className="rounded-lg border border-[#32C997]/40 bg-[#32C997]/10 px-3.5 py-2.5 text-xs text-[#32C997]">
          {statusBanner}
        </div>
      )}

      {/* Confirmation Gate Card (Only when voice command proposes a DB write) */}
      {pendingOrchestration?.requiresConfirmation && pendingOrchestration.pendingAction && (
        <div className="rounded-lg border border-[#F3B64A]/50 bg-[#F3B64A]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <p className="text-[11px] font-semibold text-[#F3B64A]">Confirmation Required Before Saving</p>
            <p className="text-sm font-semibold text-white">{pendingOrchestration.pendingAction.title}</p>
            <p className="text-xs text-[#F5F5FA]/80">{pendingOrchestration.pendingAction.summary}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void onConfirmPending?.()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#32C997] px-3.5 py-2 text-xs font-semibold text-[#090B18] hover:opacity-90 whitespace-nowrap"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Confirm &amp; Save</span>
            </button>
            <button
              type="button"
              onClick={() => onCancelPending?.()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#23284A] bg-[#090B18] px-3 py-2 text-xs font-medium text-[#9296AD] hover:text-white whitespace-nowrap"
            >
              <X className="h-3.5 w-3.5" />
              <span>Cancel</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
