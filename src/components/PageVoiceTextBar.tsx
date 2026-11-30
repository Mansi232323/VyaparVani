import React, { useCallback, useId, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { getLanguageAdapter } from '../voice/languages';
import { useVoiceEngine } from '../voice/useVoiceEngine';
import type { OrchestratorResponse } from '../types/index';

export interface LocalCommandResult {
  handled: boolean;
  message: string;
  speakText?: string;
}

interface PageVoiceTextBarProps {
  title: string;
  placeholder?: string;
  quickPrompts: string[];
  extraActions?: React.ReactNode;
  onLocalCommand?: (text: string) => Promise<LocalCommandResult | null> | LocalCommandResult | null;
  onResponse?: (res: OrchestratorResponse) => void;
  onConfirmed?: (outcome: { message: string; result: Record<string, unknown> }) => void;
}

const UNDOABLE_TYPES = new Set(['credit_ledger', 'expense', 'customer', 'supplier', 'product', 'feedback']);

export function PageVoiceTextBar({
  title,
  placeholder,
  quickPrompts,
  extraActions,
  onLocalCommand,
  onResponse,
  onConfirmed,
}: PageVoiceTextBarProps) {
  const { activeBusiness, language, bumpDataVersion, isOffline } = useApp();
  const inputId = useId();
  const adapter = getLanguageAdapter(language);

  const [command, setCommand] = useState('');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [response, setResponse] = useState<OrchestratorResponse | null>(null);
  const [localOutcome, setLocalOutcome] = useState<{ message: string } | null>(null);
  const [confirmOutcome, setConfirmOutcome] = useState<{
    message: string;
    undoToken?: { entityType: string; entityId: string };
  } | null>(null);

  const executeRef = useRef<(raw: string) => Promise<void>>(async () => {});

  const {
    isListening,
    isSpeaking,
    micError,
    audioLevels,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
  } = useVoiceEngine(language, (finalTranscript) => {
    setCommand(finalTranscript);
    void executeRef.current(finalTranscript);
  });

  const executeCommand = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || !activeBusiness) return;

      setProcessing(true);
      setErrorMsg(null);
      setResponse(null);
      setLocalOutcome(null);
      setConfirmOutcome(null);

      try {
        if (onLocalCommand) {
          const localRes = await onLocalCommand(text);
          if (localRes?.handled) {
            setLocalOutcome({ message: localRes.message });
            if (autoSpeak) {
              speak(localRes.speakText || localRes.message);
            }
            return;
          }
        }

        if (isOffline) {
          setErrorMsg('You are currently offline. Voice AI routing needs network connection; manual forms below queue offline safely.');
          return;
        }

        const res = await api.sendVoiceCommand(activeBusiness.id, text, language);
        setResponse(res);
        onResponse?.(res);
        if (autoSpeak && res.spokenText) {
          speak(res.spokenText);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to process command.');
      } finally {
        setProcessing(false);
      }
    },
    [activeBusiness, autoSpeak, isOffline, language, onLocalCommand, onResponse, speak],
  );

  executeRef.current = executeCommand;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executeCommand(command);
  };

  const handleConfirmPending = async () => {
    if (!activeBusiness || !response?.pendingAction) return;
    setConfirming(true);
    setErrorMsg(null);
    try {
      const outcome = await api.confirmAgentAction(activeBusiness.id, {
        workflowId: response.workflowId,
        actionType: response.pendingAction.actionType,
        payload: response.pendingAction.payload,
      });
      const validUndo =
        outcome.undoToken && UNDOABLE_TYPES.has(outcome.undoToken.entityType)
          ? outcome.undoToken
          : undefined;
      setConfirmOutcome({ message: outcome.message, undoToken: validUndo });
      setResponse(null);
      setCommand('');
      if (autoSpeak) {
        speak(outcome.message);
      }
      bumpDataVersion();
      onConfirmed?.(outcome);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not confirm action.');
    } finally {
      setConfirming(false);
    }
  };

  const handleUndo = async () => {
    if (!activeBusiness || !confirmOutcome?.undoToken) return;
    setConfirming(true);
    try {
      const res = await api.undoAgentAction(
        activeBusiness.id,
        confirmOutcome.undoToken.entityType,
        confirmOutcome.undoToken.entityId,
      );
      setConfirmOutcome({ message: res.message });
      if (autoSpeak) speak(res.message);
      bumpDataVersion();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Undo failed.');
    } finally {
      setConfirming(false);
    }
  };

  const activeMessageText = confirmOutcome?.message || localOutcome?.message || response?.displayText || '';

  return (
    <section
      aria-label={`${title} Voice and Text Command Bar`}
      className="rounded-xl border border-[#242847] bg-[#12152B] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Mic className="h-4 w-4 text-[#8157FF] shrink-0" />
          <h2 className="text-xs font-semibold uppercase tracking-wide text-[#F5F5FA] truncate">
            {title} · Voice &amp; Text
          </h2>
          <span className="text-[11px] font-mono text-[#9296AD] whitespace-nowrap">
            {adapter.name}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {extraActions}
          <button
            type="button"
            aria-pressed={autoSpeak}
            onClick={() => {
              if (autoSpeak) stopSpeaking();
              setAutoSpeak(!autoSpeak);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${
              autoSpeak
                ? 'border-[#32C997]/40 bg-[#32C997]/10 text-[#32C997]'
                : 'border-[#242847] bg-[#171A30] text-[#9296AD] hover:text-white'
            }`}
          >
            {autoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            {autoSpeak ? 'Voice Reply On' : 'Voice Reply Muted'}
          </button>
          {isSpeaking && (
            <button
              type="button"
              onClick={stopSpeaking}
              className="inline-flex items-center gap-1 rounded-lg border border-[#F06C7A]/40 bg-[#F06C7A]/10 px-2.5 py-1 text-[11px] font-medium text-[#F06C7A] whitespace-nowrap shrink-0"
            >
              <Square className="h-3 w-3" />
              Stop Audio
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={isListening ? stopListening : () => void startListening()}
            aria-label={isListening ? `Stop voice listening for ${title}` : `Speak command for ${title}`}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              isListening
                ? 'bg-[#F06C7A] text-white'
                : 'border border-[#8157FF]/50 bg-[#8157FF]/15 text-[#A78BFA] hover:bg-[#8157FF] hover:text-white'
            }`}
          >
            {isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            {isListening ? 'Listening...' : 'Speak'}
          </button>

          {isListening && (
            <div className="flex items-center gap-0.5 h-6 px-1" aria-hidden="true">
              {audioLevels.slice(0, 8).map((lvl, idx) => (
                <span
                  key={idx}
                  className="w-1 rounded-full bg-[#32C997] transition-all"
                  style={{ height: `${Math.round(lvl * 22)}px` }}
                />
              ))}
            </div>
          )}
        </div>

        <label htmlFor={inputId} className="sr-only">
          {title} voice or text command
        </label>
        <input
          id={inputId}
          type="text"
          value={command}
          onChange={(e) => setCommand(e.target.value)}
          placeholder={placeholder || adapter.labels.speakPrompt}
          className="flex-1 min-w-0 rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white placeholder:text-[#9296AD]/70 focus:border-[#8157FF] focus:outline-none"
        />

        <button
          type="submit"
          disabled={processing || !command.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#8157FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E44F2] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Send className="h-3.5 w-3.5" />
          {processing ? 'Running...' : 'Run'}
        </button>
      </form>

      {quickPrompts.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#9296AD] mr-1">Try:</span>
          {quickPrompts.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setCommand(q);
                void executeCommand(q);
              }}
              className="rounded-lg border border-[#242847] bg-[#171A30] px-2.5 py-1 text-[11px] text-[#C8CCE0] hover:border-[#8157FF] hover:text-white text-left"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {micError && (
        <p className="text-[11px] text-[#F3B64A]">
          {micError}
        </p>
      )}

      {errorMsg && (
        <div className="rounded-lg border border-[#F06C7A]/40 bg-[#F06C7A]/10 px-3 py-2 text-xs text-[#F06C7A]">
          {errorMsg}
        </div>
      )}

      {response?.requiresConfirmation && response.pendingAction && (
        <div className="rounded-lg border border-[#F3B64A]/50 bg-[#171A30] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#F3B64A]">{response.pendingAction.title}</p>
              <p className="text-xs text-white mt-0.5">{response.pendingAction.summary}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={confirming}
                onClick={handleConfirmPending}
                className="rounded-lg bg-[#32C997] px-3 py-1.5 text-xs font-semibold text-[#090B18] hover:bg-[#28B284] disabled:opacity-50 whitespace-nowrap"
              >
                {confirming ? 'Saving...' : 'Confirm & Save'}
              </button>
              <button
                type="button"
                onClick={() => setResponse(null)}
                className="rounded-lg border border-[#242847] px-3 py-1.5 text-xs text-[#9296AD] hover:text-white whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          </div>
          {response.pendingAction.warnings && response.pendingAction.warnings.length > 0 && (
            <div className="flex items-center gap-1.5 text-[11px] text-[#F06C7A]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{response.pendingAction.warnings.join(' ')}</span>
            </div>
          )}
        </div>
      )}

      {activeMessageText && !(response?.requiresConfirmation && response.pendingAction) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#32C997]/35 bg-[#32C997]/10 px-3 py-2 text-xs">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <CheckCircle2 className="h-4 w-4 text-[#32C997] shrink-0 mt-0.5" />
            <p className="text-[#F5F5FA] leading-relaxed">{activeMessageText}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => speak(activeMessageText)}
              className="inline-flex items-center gap-1 rounded border border-[#242847] bg-[#12152B] px-2 py-1 text-[11px] text-[#A78BFA] hover:text-white whitespace-nowrap"
            >
              <Volume2 className="h-3 w-3" />
              Hear
            </button>
            {confirmOutcome?.undoToken && (
              <button
                type="button"
                disabled={confirming}
                onClick={handleUndo}
                className="inline-flex items-center gap-1 rounded border border-[#F3B64A]/40 bg-[#12152B] px-2 py-1 text-[11px] text-[#F3B64A] hover:text-white whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" />
                Undo
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
