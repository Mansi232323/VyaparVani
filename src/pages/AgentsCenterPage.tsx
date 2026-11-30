import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Mic,
  MicOff,
  Play,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { AGENT_PROFILES } from '../utils/agentCatalog';
import { useVoiceEngine } from '../voice/useVoiceEngine';
import type { AgentActivity, AgentDefinition, OrchestratorResponse } from '../types/index';

type EnrichedAgent = AgentDefinition & {
  runCount?: number;
  lastAction?: string | null;
  lastOutput?: string | null;
  lastDurationMs?: number | null;
};

export function AgentsCenterPage() {
  const { activeBusiness, language, dataVersion, bumpDataVersion } = useApp();
  const [agents, setAgents] = useState<EnrichedAgent[]>([]);
  const [activities, setActivities] = useState<AgentActivity[]>([]);
  const [aiMode, setAiMode] = useState<'gemini' | 'deterministic'>('deterministic');
  const [prompt, setPrompt] = useState('Stock kam hai aur supplier ko order bhejne ke liye message bana do');
  const [running, setRunning] = useState(false);
  const [sweeping, setSweeping] = useState(false);
  const [lastRun, setLastRun] = useState<OrchestratorResponse | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeBusiness?.id) return;
    const res = await api.getAgentStatus(activeBusiness.id);
    setAgents(res.agents);
    setActivities(res.activities.slice(0, 15));
    setAiMode(res.aiMode);
  }, [activeBusiness?.id]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const executePrompt = useCallback(
    async (text: string) => {
      if (!activeBusiness || !text.trim()) return;
      setRunning(true);
      setStatusMessage(null);
      setErrorMessage(null);
      try {
        const res = await api.sendVoiceCommand(activeBusiness.id, text.trim(), language);
        setLastRun(res);
        bumpDataVersion();
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Orchestration failed.');
      } finally {
        setRunning(false);
      }
    },
    [activeBusiness, language, bumpDataVersion],
  );

  const voice = useVoiceEngine(language, (finalText) => {
    setPrompt(finalText);
    void executePrompt(finalText);
  });

  const handleConfirmPending = async () => {
    if (!activeBusiness || !lastRun?.pendingAction) return;
    setRunning(true);
    setErrorMessage(null);
    try {
      const outcome = await api.confirmAgentAction(activeBusiness.id, {
        workflowId: lastRun.workflowId,
        actionType: lastRun.pendingAction.actionType,
        payload: lastRun.pendingAction.payload,
      });
      setStatusMessage(outcome.message);
      setLastRun((prev) => (prev ? { ...prev, requiresConfirmation: false } : null));
      bumpDataVersion();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Confirmation failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunSweep = async () => {
    if (!activeBusiness) return;
    setSweeping(true);
    setErrorMessage(null);
    try {
      const sweep = await api.runAllAgents(activeBusiness.id, language);
      setStatusMessage(
        `Diagnostic sweep completed across all 7 specialist workspaces in ${sweep.totalDurationMs}ms.`,
      );
      bumpDataVersion();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Sweep failed.');
    } finally {
      setSweeping(false);
    }
  };

  return (
    <AppShell title="AI Workforce Hub">
      <div className="space-y-6">
        {/* Multi-Agent Voice Dispatcher */}
        <section className="rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <p className="text-xs text-[#9296AD]">
                {aiMode === 'gemini' ? 'Gemini 4 Hydrogen + SQL Tools' : 'Deterministic NLU + SQL'} · {activeBusiness?.name}
              </p>
              <h2 className="font-display text-lg font-bold text-white mt-0.5">
                Voice Command Dispatcher &amp; Specialist Directory
              </h2>
              <p className="text-xs text-[#9296AD]">
                Dispatch a cross-agent command here or open any of the 7 standalone specialist workspaces below.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunSweep}
              disabled={sweeping}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#8157FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E44F2] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>{sweeping ? 'Running Diagnostics...' : 'Run All 7 Agents Sweep'}</span>
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void executePrompt(prompt);
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <button
              type="button"
              onClick={voice.isListening ? voice.stopListening : voice.startListening}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                voice.isListening
                  ? 'border-[#F06C7A] bg-[#F06C7A]/15 text-[#F06C7A]'
                  : 'border-[#23284A] bg-[#090B18] text-[#A78BFA] hover:border-[#8157FF]'
              }`}
            >
              {voice.isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              <span>{voice.isListening ? 'Stop Mic' : 'Voice'}</span>
            </button>
            <input
              type="text"
              aria-label="Multi-agent voice goal"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Speak or type any multi-agent business goal..."
              className="flex-1 rounded-lg border border-[#23284A] bg-[#090B18] px-3.5 py-2 text-sm text-white focus:border-[#8157FF] focus:outline-none"
            />
            <button
              type="submit"
              disabled={running || !prompt.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#8157FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E44F2] disabled:opacity-60 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{running ? 'Executing...' : 'Dispatch'}</span>
            </button>
          </form>

          {errorMessage && (
            <div className="rounded-lg border border-[#F06C7A]/40 bg-[#F06C7A]/10 px-3.5 py-2 text-xs text-[#F06C7A]">
              {errorMessage}
            </div>
          )}

          {statusMessage && (
            <div className="flex items-center gap-2 rounded-lg border border-[#32C997]/40 bg-[#32C997]/10 px-3.5 py-2 text-xs text-[#32C997]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          {lastRun && (
            <div className="rounded-lg border border-[#8157FF]/40 bg-[#090B18] p-4 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-[11px] text-[#D6B46A]">{lastRun.intent}</p>
                  <p className="text-sm font-semibold text-white mt-0.5">{lastRun.displayText}</p>
                </div>
                <button
                  type="button"
                  onClick={() => voice.speak(lastRun.spokenText)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#23284A] bg-[#10142A] px-2.5 py-1 text-[11px] text-[#A78BFA] hover:text-white shrink-0"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Speak</span>
                </button>
              </div>

              {lastRun.requiresConfirmation && lastRun.pendingAction && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#202442]">
                  <p className="text-xs text-[#F3B64A]">{lastRun.pendingAction.summary}</p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmPending}
                      className="inline-flex items-center gap-1 rounded-md bg-[#32C997] px-3 py-1.5 text-xs font-semibold text-[#090B18]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Confirm &amp; Save</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setLastRun((prev) => (prev ? { ...prev, requiresConfirmation: false } : null))
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[#23284A] px-3 py-1.5 text-xs text-[#9296AD]"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Cancel</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Clean Directory Table Linking to the 7 Separate Agent Workspaces */}
        <section className="rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">7 Dedicated Agent Workspaces</h3>
              <p className="text-xs text-[#9296AD]">
                Each specialist operates in its own standalone voice-first workspace
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#202442] text-left text-[#9296AD]">
                  <th className="py-2 pr-3 font-medium">Agent</th>
                  <th className="py-2 pr-3 font-medium">Specialty</th>
                  <th className="py-2 pr-3 font-medium">Latest Output</th>
                  <th className="py-2 pr-3 font-medium text-right">Runs</th>
                  <th className="py-2 text-right font-medium">Open Workspace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202442]">
                {AGENT_PROFILES.map((prof) => {
                  const live = agents.find((a) => a.id === prof.id);
                  return (
                    <tr key={prof.id} className="hover:bg-[#141833]/60">
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span className="font-mono text-[#D6B46A] mr-2">{prof.code}.</span>
                        <span className="font-semibold text-white">{prof.name}</span>
                      </td>
                      <td className="py-3 pr-3 text-[#A78BFA] whitespace-nowrap">{prof.specialty}</td>
                      <td className="py-3 pr-3 text-[#9296AD] max-w-md truncate">
                        {live?.lastOutput || prof.description}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono text-white tabular-nums">
                        {live?.runCount ?? 0}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <Link
                          to={prof.route}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#8157FF]/50 bg-[#8157FF]/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#8157FF] transition-colors"
                        >
                          <span>Launch</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Recent Cross-Agent Timeline */}
        <section className="rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">Recent Cross-Agent Activity</h3>
          <div className="divide-y divide-[#202442]">
            {activities.length === 0 ? (
              <p className="py-4 text-xs text-[#9296AD]">
                No agent activity yet. Open any workspace above or run a diagnostic sweep.
              </p>
            ) : (
              activities.map((a) => (
                <div key={a.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-white">
                      {a.agentName} · <span className="text-[#A78BFA]">{a.action}</span>
                    </p>
                    <p className="text-[#9296AD] truncate">{a.outputSummary}</p>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums shrink-0">
                    <span className="text-[#9296AD]">{a.durationMs}ms</span>
                    <span className={a.status === 'completed' ? 'text-[#32C997]' : 'text-[#F3B64A]'}>
                      {a.status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
