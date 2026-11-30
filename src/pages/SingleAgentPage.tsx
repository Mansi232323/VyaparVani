import React, { useCallback, useEffect, useState } from 'react';
import { NavLink, useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { VoiceAgentConsole } from '../components/VoiceAgentConsole';
import { CrmAgentWorkspace } from '../components/agents/CrmAgentWorkspace';
import { FinanceAgentWorkspace } from '../components/agents/FinanceAgentWorkspace';
import { SalesAgentWorkspace } from '../components/agents/SalesAgentWorkspace';
import { StockAgentWorkspace } from '../components/agents/StockAgentWorkspace';
import { StrategyAgentWorkspace } from '../components/agents/StrategyAgentWorkspace';
import { UdharAgentWorkspace } from '../components/agents/UdharAgentWorkspace';
import { VaniVoiceWorkspace, type VoiceTurnItem } from '../components/agents/VaniVoiceWorkspace';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { AGENT_PROFILES, getAgentProfile } from '../utils/agentCatalog';
import { useVoiceEngine } from '../voice/useVoiceEngine';
import type {
  AgentActivity,
  CreditEntry,
  Customer,
  DashboardSummary,
  Expense,
  OrchestratorResponse,
  Product,
  ReorderRecommendation,
  Sale,
} from '../types/index';

export function SingleAgentPage() {
  const { agentId } = useParams<{ agentId: string }>();
  const profile = getAgentProfile(agentId);
  const { activeBusiness, language, setLanguage, dataVersion, bumpDataVersion } = useApp();

  const [busy, setBusy] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [aiMode, setAiMode] = useState<'gemini' | 'deterministic'>('deterministic');
  const [lastSpoken, setLastSpoken] = useState<string | null>(null);
  const [pendingOrchestration, setPendingOrchestration] = useState<OrchestratorResponse | null>(null);
  const [lastOrchestration, setLastOrchestration] = useState<OrchestratorResponse | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Domain datasets loaded strictly for active specialist workspace
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [creditEntries, setCreditEntries] = useState<CreditEntry[]>([]);
  const [recommendations, setRecommendations] = useState<ReorderRecommendation[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [agentActivities, setAgentActivities] = useState<AgentActivity[]>([]);
  const [vaniHistory, setVaniHistory] = useState<VoiceTurnItem[]>([]);
  const [crmDraft, setCrmDraft] = useState<string | null>(null);
  const [crmSelectedCustomer, setCrmSelectedCustomer] = useState<Customer | null>(null);
  const [strategyAnswer, setStrategyAnswer] = useState<string | null>(null);

  const loadWorkspaceData = useCallback(async () => {
    if (!activeBusiness?.id) return;
    const bizId = activeBusiness.id;
    try {
      const statusRes = await api.getAgentStatus(bizId);
      setAiMode(statusRes.aiMode);
      setAgentActivities(statusRes.activities.filter((a) => a.agentId === profile.id).slice(0, 10));

      if (profile.id === 'sales') {
        const [dash, prodRes, salesRes] = await Promise.all([
          api.getDashboard(bizId, 30),
          api.getProducts(bizId),
          api.getSales(bizId),
        ]);
        setSummary(dash);
        setProducts(prodRes.products);
        setSales(salesRes.sales);
      } else if (profile.id === 'udhar') {
        const creditRes = await api.getCredit(bizId);
        setCustomers(creditRes.customers);
        setCreditEntries(creditRes.entries);
      } else if (profile.id === 'stock') {
        const invRes = await api.getInventory(bizId);
        setProducts(invRes.products);
        setRecommendations(invRes.reorderRecommendations);
      } else if (profile.id === 'finance') {
        const [dash, expRes] = await Promise.all([
          api.getDashboard(bizId, 30),
          api.getExpenses(bizId),
        ]);
        setSummary(dash);
        setExpenses(expRes.expenses);
      } else if (profile.id === 'crm') {
        const custRes = await api.getCustomers(bizId);
        setCustomers(custRes.customers);
      } else if (profile.id === 'strategy') {
        const [dash, invRes] = await Promise.all([
          api.getDashboard(bizId, 30),
          api.getInventory(bizId),
        ]);
        setSummary(dash);
        setRecommendations(invRes.reorderRecommendations);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to load agent workspace.');
    }
  }, [activeBusiness?.id, profile.id]);

  // Clear transient interaction state only when switching agents or businesses
  useEffect(() => {
    setStatusBanner(null);
    setErrorBanner(null);
    setPendingOrchestration(null);
    setLastOrchestration(null);
    setLastSpoken(null);
    setCrmDraft(null);
    setCrmSelectedCustomer(null);
    setStrategyAnswer(null);
  }, [profile.id, activeBusiness?.id]);

  // Reload SQL datasets when agent, business, or dataVersion updates
  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData, dataVersion]);

  const executePrompt = useCallback(
    async (promptText?: string) => {
      if (!activeBusiness?.id) return;
      const trimmed = promptText?.trim() || undefined;
      setBusy(true);
      setStatusBanner(null);
      setErrorBanner(null);

      if (profile.id === 'vani' && trimmed) {
        setVaniHistory((prev) => [
          {
            id: `turn-u-${Date.now()}`,
            speaker: 'merchant',
            text: trimmed,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
          ...prev,
        ]);
      }

      try {
        const res = await api.runSingleAgent(activeBusiness.id, profile.id, language, trimmed);
        setLastSpoken(res.spokenText || res.summary);
        setLastOrchestration(res.orchestratorResponse ?? null);

        if (res.orchestratorResponse?.requiresConfirmation) {
          setPendingOrchestration(res.orchestratorResponse);
        } else {
          setPendingOrchestration(null);
          setStatusBanner(res.summary);
        }

        if (profile.id === 'vani') {
          setVaniHistory((prev) => [
            {
              id: `turn-a-${Date.now()}`,
              speaker: 'vani',
              text: res.spokenText || res.summary,
              intent: res.orchestratorResponse?.intent,
              engine: res.aiMode,
              durationMs: res.durationMs,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            },
            ...prev,
          ]);
        }

        if (profile.id === 'crm' && res.data) {
          if (typeof res.data.draftReminder === 'string') {
            setCrmDraft(res.data.draftReminder);
          }
          if (res.data.selectedCustomer && typeof res.data.selectedCustomer === 'object') {
            setCrmSelectedCustomer(res.data.selectedCustomer as Customer);
          }
        }

        if (profile.id === 'strategy') {
          setStrategyAnswer(res.summary);
        }

        if (autoSpeak && (res.spokenText || res.summary)) {
          voice.speak(res.spokenText || res.summary);
        }
        bumpDataVersion();
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : `Failed to run ${profile.name}.`);
      } finally {
        setBusy(false);
      }
    },
    [activeBusiness?.id, autoSpeak, bumpDataVersion, language, profile.id, profile.name],
  );

  const voice = useVoiceEngine(language, (finalTranscript) => {
    void executePrompt(finalTranscript);
  });

  const handleConfirmPending = async () => {
    if (!activeBusiness?.id || !pendingOrchestration?.pendingAction) return;
    setBusy(true);
    setErrorBanner(null);
    try {
      const outcome = await api.confirmAgentAction(activeBusiness.id, {
        workflowId: pendingOrchestration.workflowId,
        actionType: pendingOrchestration.pendingAction.actionType,
        payload: pendingOrchestration.pendingAction.payload,
      });
      setStatusBanner(outcome.message);
      setLastSpoken(outcome.message);
      setPendingOrchestration(null);
      if (autoSpeak) voice.speak(outcome.message);
      bumpDataVersion();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Confirmation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelPending = () => {
    setPendingOrchestration(null);
    setStatusBanner('Pending action cancelled. No ledger changes saved.');
  };

  return (
    <AppShell title={profile.name}>
      <div className="space-y-6">
        {/* Horizontal Agent Workspace Switcher */}
        <nav
          aria-label="Specialist Agent Switcher"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#202442]"
        >
          {AGENT_PROFILES.map((item) => (
            <NavLink
              key={item.id}
              to={item.route}
              className={({ isActive }) =>
                `px-3 py-2 text-xs font-medium whitespace-nowrap rounded-lg transition-colors shrink-0 ${
                  isActive
                    ? 'bg-[#8157FF] text-white'
                    : 'text-[#9296AD] hover:text-white hover:bg-[#10142A]'
                }`
              }
            >
              {item.code}. {item.shortName}
            </NavLink>
          ))}
        </nav>

        {/* Dedicated Voice-First Console for this Specialist Agent */}
        <VoiceAgentConsole
          profile={profile}
          language={language}
          voice={voice}
          autoSpeak={autoSpeak}
          onToggleAutoSpeak={() => setAutoSpeak((prev) => !prev)}
          busy={busy}
          onExecuteVoicePrompt={(text) => executePrompt(text)}
          onRefreshAudit={() => executePrompt()}
          lastSpokenResponse={lastSpoken}
          pendingOrchestration={pendingOrchestration}
          onConfirmPending={handleConfirmPending}
          onCancelPending={handleCancelPending}
          statusBanner={statusBanner}
          errorBanner={errorBanner}
        />

        {/* Unique Domain Workspace for the Selected Agent */}
        {profile.id === 'vani' && (
          <VaniVoiceWorkspace
            language={language}
            onSelectLanguage={setLanguage}
            lastOrchestration={lastOrchestration}
            history={vaniHistory}
            onSpeak={voice.speak}
            onRunSample={(cmd) => void executePrompt(cmd)}
          />
        )}

        {profile.id === 'sales' && (
          <SalesAgentWorkspace
            summary={summary}
            products={products}
            sales={sales}
            onVoiceBillItem={(cmd) => void executePrompt(cmd)}
            onSpeak={voice.speak}
          />
        )}

        {profile.id === 'udhar' && (
          <UdharAgentWorkspace
            customers={customers}
            entries={creditEntries}
            onTriggerVoiceCommand={(cmd) => void executePrompt(cmd)}
            onSpeak={voice.speak}
          />
        )}

        {profile.id === 'stock' && (
          <StockAgentWorkspace
            products={products}
            recommendations={recommendations}
            onTriggerVoiceCommand={(cmd) => void executePrompt(cmd)}
            onSpeak={voice.speak}
          />
        )}

        {profile.id === 'finance' && (
          <FinanceAgentWorkspace
            summary={summary}
            expenses={expenses}
            dailyBudget={activeBusiness?.dailyPurchaseBudget ?? 15000}
            onSpeak={voice.speak}
          />
        )}

        {profile.id === 'crm' && (
          <CrmAgentWorkspace
            businessName={activeBusiness?.name || 'Your Business'}
            customers={customers}
            voiceDraftedMessage={crmDraft}
            voiceSelectedCustomer={crmSelectedCustomer}
            onDraftForCustomer={(cmd) => void executePrompt(cmd)}
            onSpeak={voice.speak}
          />
        )}

        {profile.id === 'strategy' && (
          <StrategyAgentWorkspace
            businessName={activeBusiness?.name || 'Your Business'}
            summary={summary}
            recommendations={recommendations}
            strategyAnswer={strategyAnswer}
            aiMode={aiMode}
            onSpeak={voice.speak}
          />
        )}

        {/* Agent-Scoped Recent Execution Log */}
        <section className="rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">{profile.name} Execution History</h3>
            <span className="text-xs font-mono text-[#9296AD] tabular-nums">
              {agentActivities.length} recent logs
            </span>
          </div>
          {agentActivities.length === 0 ? (
            <p className="text-xs text-[#9296AD] py-2">
              No logged executions for {profile.name} yet. Speak a command or run a live audit above.
            </p>
          ) : (
            <div className="divide-y divide-[#202442]">
              {agentActivities.map((act) => (
                <div key={act.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-white">{act.action}</p>
                    <p className="text-[#9296AD] truncate">{act.outputSummary}</p>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums shrink-0">
                    <span className="text-[#9296AD]">{act.durationMs}ms</span>
                    <span className={act.status === 'completed' ? 'text-[#32C997]' : 'text-[#F3B64A]'}>
                      {act.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
