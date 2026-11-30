import React from 'react';
import { Volume2 } from 'lucide-react';
import { LANGUAGE_ADAPTERS } from '../../voice/languages';
import type { LanguageCode, OrchestratorResponse } from '../../types/index';

export interface VoiceTurnItem {
  id: string;
  speaker: 'merchant' | 'vani';
  text: string;
  intent?: string;
  engine?: string;
  durationMs?: number;
  timestamp: string;
}

interface VaniVoiceWorkspaceProps {
  language: LanguageCode;
  onSelectLanguage: (lang: LanguageCode) => void;
  lastOrchestration: OrchestratorResponse | null;
  history: VoiceTurnItem[];
  onSpeak: (text: string, overrideLocale?: string) => void;
  onRunSample: (cmd: string) => void;
}

export function VaniVoiceWorkspace({
  language,
  onSelectLanguage,
  lastOrchestration,
  history,
  onSpeak,
  onRunSample,
}: VaniVoiceWorkspaceProps) {
  const payloadEntries = lastOrchestration?.pendingAction?.payload
    ? Object.entries(lastOrchestration.pendingAction.payload).filter(
        ([k, v]) => k !== 'items' && typeof v !== 'object' && String(v).trim() !== '',
      )
    : [];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Conversation Feed + NLU Inspector */}
      <div className="xl:col-span-7 space-y-6">
        <div className="rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">Voice Conversation Stream</h3>
              <p className="text-xs text-[#9296AD]">Real-time merchant speech and Vani spoken responses</p>
            </div>
            <span className="text-xs font-mono text-[#9296AD] tabular-nums">{history.length} turns</span>
          </div>

          <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
            {history.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#9296AD]">
                Speak or submit a command above to inspect Vani&apos;s live multilingual intent parsing and spoken responses.
              </p>
            ) : (
              history.map((turn) => (
                <div
                  key={turn.id}
                  className={`rounded-lg border px-4 py-3 text-xs space-y-1.5 ${
                    turn.speaker === 'merchant'
                      ? 'border-[#23284A] bg-[#090B18]'
                      : 'border-[#8157FF]/35 bg-[#151935]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#9296AD]">
                    <span className="font-semibold text-white">
                      {turn.speaker === 'merchant' ? 'Merchant Speech' : 'Vani Voice Agent'}
                    </span>
                    <div className="flex items-center gap-2 font-mono tabular-nums">
                      {turn.intent && <span className="text-[#D6B46A]">{turn.intent}</span>}
                      {turn.durationMs != null && <span>{turn.durationMs}ms</span>}
                      <span>{turn.timestamp}</span>
                    </div>
                  </div>
                  <p className="text-sm text-[#F5F5FA] leading-relaxed">{turn.text}</p>
                  {turn.speaker === 'vani' && (
                    <button
                      type="button"
                      onClick={() => onSpeak(turn.text)}
                      className="inline-flex items-center gap-1 text-[11px] text-[#A78BFA] hover:text-white"
                    >
                      <Volume2 className="h-3 w-3" />
                      <span>Replay Voice</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* NLU Entity & Pipeline Inspector */}
        <div className="rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">NLU Entity &amp; Trace Breakdown</h3>
          {!lastOrchestration ? (
            <p className="text-xs text-[#9296AD]">
              Run any voice command to inspect classified intent, extracted business entities, and confirmation gating.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-[#202442] pb-3 text-xs">
                <div>
                  <p className="text-[11px] text-[#9296AD]">Intent</p>
                  <p className="font-mono font-semibold text-[#D6B46A] mt-0.5 truncate">{lastOrchestration.intent}</p>
                </div>
                <div>
                  <p className="text-[11px] text-[#9296AD]">Engine</p>
                  <p className="font-mono font-semibold text-[#32C997] mt-0.5">{lastOrchestration.aiMode}</p>
                </div>
                <div>
                  <p className="text-[11px] text-[#9296AD]">Write Safety</p>
                  <p className="font-medium text-white mt-0.5">
                    {lastOrchestration.requiresConfirmation ? 'Confirm-Gated' : 'Read Query'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#9296AD]">Agents Used</p>
                  <p className="font-mono font-semibold text-white mt-0.5 tabular-nums">
                    {lastOrchestration.agentTrace.length}
                  </p>
                </div>
              </div>

              {payloadEntries.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[#202442] text-left text-[#9296AD]">
                        <th className="py-1.5 pr-3 font-medium">Extracted Entity</th>
                        <th className="py-1.5 font-medium">Resolved Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#202442]">
                      {payloadEntries.map(([key, val]) => (
                        <tr key={key}>
                          <td className="py-2 pr-3 font-mono text-[#A78BFA]">{key}</td>
                          <td className="py-2 text-white">{String(val)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: 12-Language Acoustic Switchboard */}
      <div className="xl:col-span-5 rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-white">12-Language Voice Matrix</h3>
          <p className="text-xs text-[#9296AD]">
            Switch active speech &amp; TTS locale, test native commands, or preview pronunciation
          </p>
        </div>

        <div className="divide-y divide-[#202442]">
          {LANGUAGE_ADAPTERS.map((lang) => {
            const active = lang.code === language;
            return (
              <div key={lang.code} className="py-2.5 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onSelectLanguage(lang.code)}
                  className="text-left min-w-0 flex-1 group"
                >
                  <div className="flex items-center gap-2 text-xs">
                    <span className={`font-semibold ${active ? 'text-[#8157FF]' : 'text-white group-hover:text-[#A78BFA]'}`}>
                      {lang.name}
                    </span>
                    <span className="text-[#9296AD]">·</span>
                    <span className="text-[#9296AD] truncate">{lang.nativeName}</span>
                  </div>
                  <p className="text-[11px] text-[#9296AD] truncate mt-0.5">{lang.sampleCommand}</p>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSpeak(lang.sampleCommand, lang.ttsLocale)}
                    aria-label={`Hear ${lang.name} sample`}
                    className="rounded-md border border-[#23284A] bg-[#090B18] p-1.5 text-[#A78BFA] hover:text-white"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectLanguage(lang.code);
                      onRunSample(lang.sampleCommand);
                    }}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                      active
                        ? 'bg-[#8157FF] text-white'
                        : 'border border-[#23284A] bg-[#090B18] text-[#9296AD] hover:text-white'
                    }`}
                  >
                    {active ? 'Active' : 'Use'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
