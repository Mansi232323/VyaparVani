import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Bot,
  Check,
  Mic,
  MicOff,
  QrCode,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { useVoiceEngine } from '../voice/useVoiceEngine';
import { getLanguageAdapter } from '../voice/languages';
import type { OrchestratorResponse } from '../types/index';
import { VoiceWaveform } from './VoiceWaveform';

interface VoiceCommandWidgetProps {
  compact?: boolean;
}

const QUICK_COMMANDS = [
  'Ramesh ne 500 rupaye ka samaan udhaar liya',
  'Kal Sita ne 300 rupaye diye the',
  'Aaj ki total sales kitni hui?',
  'Milk ka stock kitna bacha hai?',
  'Stock kam hai aur supplier ko order bhejne ke liye message bana do',
  'Is hafte sabse zyada kya bika?',
];

export function VoiceCommandWidget({ compact = false }: VoiceCommandWidgetProps) {
  const { activeBusiness, language, bumpDataVersion, isOffline } = useApp();
  const [inputText, setInputText] = useState('');
  const [processing, setProcessing] = useState(false);
  const [response, setResponse] = useState<OrchestratorResponse | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [undoToken, setUndoToken] = useState<{ entityType: string; entityId: string } | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const upiUri = typeof response?.data?.upiUri === 'string' ? response.data.upiUri : '';
  useEffect(() => {
    let active = true;
    if (!upiUri) {
      setQrDataUrl(null);
      return;
    }
    QRCode.toDataURL(upiUri, { width: 180, margin: 1, color: { dark: '#090B18', light: '#FFFFFF' } })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [upiUri]);

  const adapter = getLanguageAdapter(language);

  const executeCommand = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || !activeBusiness) return;
    if (isOffline) {
      setErrorMsg('Voice AI orchestrator requires connectivity. Use Sales, Credit, or Expenses forms to queue transactions offline.');
      return;
    }

    setProcessing(true);
    setErrorMsg(null);
    setStatusBanner(null);
    setUndoToken(null);

    try {
      const res = await api.sendVoiceCommand(activeBusiness.id, trimmed, language);
      setResponse(res);
      if (autoSpeak && res.spokenText) {
        speak(res.spokenText);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process voice command.');
    } finally {
      setProcessing(false);
    }
  };

  const {
    isListening,
    isSpeaking,
    transcript,
    setTranscript,
    micError,
    audioLevels,
    speechSupport,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
  } = useVoiceEngine(language, (finalText) => {
    setInputText(finalText);
    executeCommand(finalText);
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeCommand(inputText || transcript);
  };

  const handleConfirm = async () => {
    if (!response?.pendingAction || !activeBusiness) return;
    setConfirming(true);
    setErrorMsg(null);
    try {
      const outcome = await api.confirmAgentAction(activeBusiness.id, {
        workflowId: response.workflowId,
        actionType: response.pendingAction.actionType,
        payload: response.pendingAction.payload,
      });
      setStatusBanner(outcome.message);
      setUndoToken(outcome.undoToken || null);
      setResponse((prev) =>
        prev
          ? {
              ...prev,
              requiresConfirmation: false,
              pendingAction: undefined,
            }
          : null,
      );
      bumpDataVersion();
      if (autoSpeak) {
        speak(outcome.message);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Confirmation failed.');
    } finally {
      setConfirming(false);
    }
  };

  const handleCancelPending = () => {
    setResponse((prev) =>
      prev
        ? {
            ...prev,
            requiresConfirmation: false,
            pendingAction: undefined,
            displayText: 'Action cancelled. No changes were saved to the database.',
          }
        : null,
    );
    stopSpeaking();
  };

  const handleUndo = async () => {
    if (!undoToken || !activeBusiness) return;
    try {
      const res = await api.undoAgentAction(activeBusiness.id, undoToken.entityType, undoToken.entityId);
      setStatusBanner(res.message);
      setUndoToken(null);
      bumpDataVersion();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not undo entry.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Mic & Waveform Stage */}
      <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#202442]">
          <div>
            <h3 className="text-sm font-semibold text-[#F5F5FA]">{adapter.labels.voiceAssistant}</h3>
            <p className="text-xs text-[#9296AD]">
              {adapter.name} · {speechSupport.recognitionAvailable && speechSupport.localeSupported ? 'Mic + Text Ready' : 'Text Fallback Active'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (isSpeaking) stopSpeaking();
                setAutoSpeak((s) => !s);
              }}
              aria-label={autoSpeak ? 'Mute spoken voice responses' : 'Enable spoken voice responses'}
              className="rounded-lg border border-[#242847] bg-[#171A30] p-2 text-[#9296AD] hover:text-[#F5F5FA] transition-colors"
              title={autoSpeak ? 'Voice Output On' : 'Voice Output Muted'}
            >
              {autoSpeak ? <Volume2 className="h-4 w-4 text-[#A78BFA]" /> : <VolumeX className="h-4 w-4" />}
            </button>
            {isSpeaking && (
              <button
                type="button"
                onClick={stopSpeaking}
                className="rounded-lg border border-[#242847] bg-[#171A30] px-2.5 py-1.5 text-xs font-medium text-[#F3B64A] hover:bg-[#1E223D] whitespace-nowrap"
              >
                Stop Audio
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col items-center py-4 gap-3">
          <button
            type="button"
            onClick={() => (isListening ? stopListening() : startListening())}
            aria-label={isListening ? 'Stop microphone listening' : 'Start microphone listening'}
            className={`relative flex h-16 w-16 items-center justify-center rounded-full border transition-transform duration-150 active:scale-95 ${
              isListening
                ? 'border-[#F06C7A] bg-[#F06C7A]/20 text-[#F06C7A] shadow-lg shadow-[#F06C7A]/20'
                : 'border-[#8157FF]/60 bg-[#8157FF]/20 text-[#F5F5FA] hover:bg-[#8157FF]/30'
            }`}
          >
            {isListening ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
          </button>

          <VoiceWaveform levels={audioLevels} active={isListening} speaking={isSpeaking} />

          <p className="text-xs text-[#9296AD] text-center">
            {isListening
              ? 'Listening... speak naturally'
              : processing
              ? 'Orchestrating specialist agents...'
              : 'Tap microphone or type a command below'}
          </p>

          {micError && (
            <p className="text-xs text-[#F3B64A] text-center max-w-sm">{micError}</p>
          )}
        </div>

        {/* Text Fallback Form */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <label htmlFor={compact ? 'voice-cmd-drawer' : 'voice-cmd-main'} className="sr-only">
            Voice or text business command
          </label>
          <input
            id={compact ? 'voice-cmd-drawer' : 'voice-cmd-main'}
            type="text"
            value={inputText}
            onChange={(e) => {
              setInputText(e.target.value);
              setTranscript(e.target.value);
            }}
            placeholder={adapter.labels.speakPrompt}
            className="flex-1 rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-sm text-[#F5F5FA] placeholder-[#9296AD]/70 focus:border-[#8157FF] focus:outline-none"
          />
          <button
            type="submit"
            disabled={processing || !(inputText.trim() || transcript.trim())}
            aria-label="Run voice command"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#8157FF] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#6E44F2] disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
          >
            <Send className="h-4 w-4" />
            <span>Run</span>
          </button>
        </form>

        {/* Quick Command Chips */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(compact ? QUICK_COMMANDS.slice(0, 3) : QUICK_COMMANDS).map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => {
                setInputText(cmd);
                executeCommand(cmd);
              }}
              className="rounded-md border border-[#242847] bg-[#171A30] px-2.5 py-1 text-left text-xs text-[#A78BFA] hover:border-[#8157FF]/50 hover:text-white transition-colors"
            >
              {cmd}
            </button>
          ))}
        </div>
      </div>

      {/* Error */}
      {errorMsg && (
        <div className="rounded-xl border border-[#F06C7A]/40 bg-[#F06C7A]/10 p-3 text-xs text-[#F06C7A]">
          {errorMsg}
        </div>
      )}

      {/* Confirmed Status + Undo */}
      {statusBanner && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#32C997]/40 bg-[#32C997]/10 p-3">
          <div className="flex items-center gap-2 text-xs text-[#32C997]">
            <Check className="h-4 w-4 shrink-0" />
            <span>{statusBanner}</span>
          </div>
          {undoToken && (
            <button
              type="button"
              onClick={handleUndo}
              className="inline-flex items-center gap-1 rounded-md border border-[#32C997]/40 px-2.5 py-1 text-xs font-medium text-[#32C997] hover:bg-[#32C997]/20 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3 w-3" />
              Undo
            </button>
          )}
        </div>
      )}

      {/* Confirmation Gate Card */}
      {response?.requiresConfirmation && response.pendingAction && (
        <div className="rounded-xl border border-[#D6B46A]/50 bg-[#171A30] p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#D6B46A]">Confirmation Required</p>
              <h4 className="text-sm font-semibold text-[#F5F5FA] mt-0.5">
                {response.pendingAction.title}
              </h4>
            </div>
            <span className="text-xs font-mono text-[#9296AD]">{response.intent}</span>
          </div>

          <p className="text-sm text-[#F5F5FA]">{response.pendingAction.summary}</p>

          {response.pendingAction.warnings && response.pendingAction.warnings.length > 0 && (
            <div className="rounded-lg border border-[#F3B64A]/40 bg-[#F3B64A]/10 px-3 py-2 text-xs text-[#F3B64A]">
              {response.pendingAction.warnings.join(' ')}
            </div>
          )}

          {typeof response.pendingAction.payload.whatsappDraft === 'string' && (
            <div className="rounded-lg border border-[#242847] bg-[#090B18] p-2.5 text-xs text-[#9296AD]">
              {response.pendingAction.payload.whatsappDraft}
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleConfirm}
              disabled={confirming}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#32C997] px-3.5 py-2 text-xs font-semibold text-[#090B18] hover:bg-[#28B284] disabled:opacity-50 whitespace-nowrap"
            >
              <Check className="h-3.5 w-3.5" />
              {confirming ? 'Saving...' : adapter.labels.confirmSave}
            </button>
            <button
              type="button"
              onClick={handleCancelPending}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#242847] bg-[#12152B] px-3.5 py-2 text-xs font-medium text-[#9296AD] hover:text-white whitespace-nowrap"
            >
              <X className="h-3.5 w-3.5" />
              {adapter.labels.cancel}
            </button>
          </div>
        </div>
      )}

      {/* Spoken / Display Result + Agent Trace */}
      {response && (
        <div className="rounded-xl border border-[#242847] bg-[#171A30] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs text-[#9296AD]">
            <span>
              Engine: {response.aiMode === 'gemini' ? 'Gemini 4 Hydrogen' : 'Local Deterministic Engine'}
            </span>
            <button
              type="button"
              onClick={() => speak(response.spokenText)}
              className="inline-flex items-center gap-1 text-[#A78BFA] hover:text-white"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Speak Again
            </button>
          </div>
          <p className="text-sm leading-relaxed text-[#F5F5FA]">{response.displayText}</p>

          {qrDataUrl && upiUri && (
            <div className="flex flex-col sm:flex-row items-center gap-3 rounded-lg border border-[#242847] bg-[#12152B] p-3">
              <img
                src={qrDataUrl}
                alt="Generated UPI QR Code"
                className="h-28 w-28 rounded-lg bg-white p-1.5 shrink-0"
              />
              <div className="min-w-0 space-y-1 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-[#32C997]">
                  <QrCode className="h-3.5 w-3.5" />
                  <span>Scannable UPI QR Ready</span>
                </div>
                <p className="text-[#9296AD] break-all font-mono text-[11px]">{upiUri}</p>
              </div>
            </div>
          )}

          <div className="border-t border-[#242847] pt-3 space-y-2">
            <p className="text-xs font-medium text-[#9296AD]">Agent Execution Timeline</p>
            <div className="space-y-1.5">
              {response.agentTrace.map((step, idx) => (
                <div
                  key={`${step.agentId}-${idx}`}
                  className="flex items-start justify-between gap-2 rounded-lg bg-[#12152B] px-3 py-2 text-xs"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <Bot className="h-3.5 w-3.5 text-[#8157FF] mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-medium text-[#F5F5FA]">
                        {step.agentName} · <span className="text-[#A78BFA]">{step.action}</span>
                      </p>
                      <p className="text-[#9296AD] truncate">{step.outputSummary}</p>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-[#9296AD] shrink-0">
                    {step.durationMs}ms
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
