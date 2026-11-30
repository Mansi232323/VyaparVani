import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Shield, Volume2, WifiOff } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageVoiceTextBar } from '../components/PageVoiceTextBar';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { formatINR } from '../utils/businessRules';
import { LANGUAGE_ADAPTERS } from '../voice/languages';
import { useVoiceEngine } from '../voice/useVoiceEngine';
import type { AuditLog, LanguageCode } from '../types/index';

export function SettingsPage() {
  const {
    user,
    activeBusiness,
    refreshBusinesses,
    language,
    setLanguage,
    simulatedOffline,
    setSimulatedOffline,
    isOffline,
    offlineQueue,
    syncOfflineQueueNow,
    resetDemoWorkspace,
    dataVersion,
  } = useApp();
  const { speak } = useVoiceEngine(language);

  const [bizName, setBizName] = useState(activeBusiness?.name || '');
  const [phone, setPhone] = useState(activeBusiness?.phone || '');
  const [gstin, setGstin] = useState(activeBusiness?.gstin || '');
  const [upiId, setUpiId] = useState(activeBusiness?.upiId || '');
  const [budget, setBudget] = useState(String(activeBusiness?.dailyPurchaseBudget || 18000));
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [aiStatus, setAiStatus] = useState<{ aiConfigured: boolean; model: string }>({
    aiConfigured: false,
    model: 'Deterministic NLU + SQL Engine',
  });
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const load = useCallback(async () => {
    if (!activeBusiness?.id) return;
    setBizName(activeBusiness.name);
    setPhone(activeBusiness.phone);
    setGstin(activeBusiness.gstin);
    setUpiId(activeBusiness.upiId || '');
    setBudget(String(activeBusiness.dailyPurchaseBudget || 18000));
    try {
      const [audRes, agRes] = await Promise.all([
        api.getAuditLogs(activeBusiness.id),
        api.getAgentStatus(activeBusiness.id),
      ]);
      setAuditLogs(audRes.logs);
      setAiStatus({ aiConfigured: agRes.aiConfigured, model: agRes.model });
    } catch {
      // ignore offline
    }
  }, [activeBusiness]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness) return;
    await api.updateBusiness(activeBusiness.id, {
      name: bizName,
      phone,
      gstin,
      upiId,
      language,
      dailyPurchaseBudget: Number(budget || 15000),
    });
    await refreshBusinesses();
    setStatusMsg('Business settings updated.');
  };

  const pendingForBiz = offlineQueue.filter((q) => q.businessId === activeBusiness?.id);

  const handleLocalCommand = async (text: string) => {
    const lower = text.toLowerCase();

    if (/\b(budget|limit)\b/i.test(lower)) {
      const amtMatch = text.match(/\b(\d{3,7})\b/);
      if (amtMatch && activeBusiness) {
        const nextBudget = Number(amtMatch[1]);
        setBudget(String(nextBudget));
        await api.updateBusiness(activeBusiness.id, {
          name: bizName,
          phone,
          gstin,
          language,
          dailyPurchaseBudget: nextBudget,
        });
        await refreshBusinesses();
        setStatusMsg(`Daily reorder budget updated to ${formatINR(nextBudget)}.`);
        return {
          handled: true,
          message: `Updated daily reorder budget to ${formatINR(nextBudget)}.`,
        };
      }
    }

    if (/\blanguage\b/i.test(lower)) {
      const matchedAdapter = LANGUAGE_ADAPTERS.find(
        (a) =>
          lower.includes(a.name.toLowerCase().split(' ')[0]) ||
          lower.includes(a.code.toLowerCase()),
      );
      if (matchedAdapter && activeBusiness) {
        setLanguage(matchedAdapter.code);
        await api.updateBusiness(activeBusiness.id, {
          name: bizName,
          phone,
          gstin,
          language: matchedAdapter.code,
          dailyPurchaseBudget: Number(budget || 15000),
        });
        await refreshBusinesses();
        setStatusMsg(`Language switched to ${matchedAdapter.name}.`);
        return {
          handled: true,
          message: `Switched Voice & UI language to ${matchedAdapter.name} (${matchedAdapter.nativeName}).`,
        };
      }
    }

    if (/\b(offline|online)\b/i.test(lower)) {
      const nextOffline = /\boffline\b/i.test(lower) && !/\bexit|online\b/i.test(lower);
      setSimulatedOffline(nextOffline);
      return {
        handled: true,
        message: nextOffline ? 'Simulated offline test mode enabled.' : 'Returned to online mode.',
      };
    }

    if (/\b(audit|logs?|activity)\b/i.test(lower)) {
      const recent = auditLogs.slice(0, 3);
      const msg =
        recent.length > 0
          ? `Latest audit entries: ${recent.map((l) => `${l.action} by ${l.userName} (${l.details})`).join('; ')}.`
          : 'No audit log entries recorded yet.';
      return { handled: true, message: msg };
    }

    return null;
  };

  return (
    <AppShell title="Settings, Offline Sync & Security Audit">
      <div className="space-y-6">
        <PageVoiceTextBar
          title="Settings & Audit"
          placeholder="Speak or type e.g. 'Set budget 25000', 'Change language to Hindi', or 'Read recent audit logs'"
          quickPrompts={[
            'Set budget 25000',
            'Change language to Hindi',
            'Read recent audit logs',
          ]}
          extraActions={
            <button
              type="button"
              onClick={() => {
                const top = auditLogs.slice(0, 2);
                speak(
                  top.length > 0
                    ? `Recent audit activity: ${top.map((l) => `${l.action}: ${l.details}`).join('. ')}`
                    : 'No audit entries recorded yet.',
                );
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#242847] bg-[#171A30] px-2.5 py-1 text-[11px] font-medium text-[#A78BFA] hover:text-white whitespace-nowrap shrink-0"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Hear Audit
            </button>
          }
          onLocalCommand={handleLocalCommand}
        />
        {statusMsg && (
          <div className="rounded-xl border border-[#32C997]/40 bg-[#32C997]/10 px-4 py-3 text-xs text-[#32C997]">
            {statusMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Business Configuration */}
          <div className="lg:col-span-6 rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-white">Business Profile &amp; Language Adapter</h2>
            <form onSubmit={handleSaveSettings} className="space-y-3">
              <div>
                <label htmlFor="set-name" className="block text-xs text-[#9296AD] mb-1">
                  Business Name
                </label>
                <input
                  id="set-name"
                  type="text"
                  value={bizName}
                  onChange={(e) => setBizName(e.target.value)}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="set-phone" className="block text-xs text-[#9296AD] mb-1">
                    Phone
                  </label>
                  <input
                    id="set-phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="set-gst" className="block text-xs text-[#9296AD] mb-1">
                    GSTIN
                  </label>
                  <input
                    id="set-gst"
                    type="text"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="set-upi" className="block text-xs text-[#9296AD] mb-1">
                    Merchant UPI ID
                  </label>
                  <input
                    id="set-upi"
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="store@okaxis"
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="set-lang" className="block text-xs text-[#9296AD] mb-1">
                    Voice &amp; UI Language
                  </label>
                  <select
                    id="set-lang"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white"
                  >
                    {LANGUAGE_ADAPTERS.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.name} ({l.nativeName})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="set-budget" className="block text-xs text-[#9296AD] mb-1">
                    Daily Reorder Budget (₹)
                  </label>
                  <input
                    id="set-budget"
                    type="number"
                    min={0}
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="rounded-lg bg-[#8157FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E44F2]"
              >
                Save Configuration
              </button>
            </form>
          </div>

          {/* Offline Queue & AI / Demo Controls */}
          <div className="lg:col-span-6 space-y-6">
            <div className="rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <WifiOff className="h-4 w-4 text-[#D6B46A]" />
                  <h2 className="text-sm font-semibold text-white">Offline-First Queue &amp; Sync</h2>
                </div>
                <span className="font-mono text-xs text-[#A78BFA] tabular-nums">
                  {pendingForBiz.length} pending
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSimulatedOffline(!simulatedOffline)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    simulatedOffline
                      ? 'border-[#F3B64A] bg-[#F3B64A]/15 text-[#F3B64A]'
                      : 'border-[#242847] bg-[#171A30] text-white'
                  }`}
                >
                  {simulatedOffline ? 'Exit Simulated Offline Mode' : 'Simulate Offline Mode'}
                </button>
                <button
                  type="button"
                  disabled={isOffline || pendingForBiz.length === 0}
                  onClick={async () => {
                    const res = await syncOfflineQueueNow();
                    setStatusMsg(`Synced ${res.syncedCount} transaction(s), skipped ${res.skippedCount} duplicate(s).`);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#32C997] px-3 py-1.5 text-xs font-semibold text-[#090B18] disabled:opacity-40"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Sync Pending Now
                </button>
              </div>

              {pendingForBiz.length > 0 && (
                <div className="space-y-1.5 pt-2">
                  {pendingForBiz.map((tx) => (
                    <div key={tx.clientTxId} className="flex justify-between rounded bg-[#090B18] px-3 py-2 text-xs">
                      <span className="text-white">{tx.label}</span>
                      <span className="font-mono text-[#F3B64A] tabular-nums">{formatINR(tx.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#32C997]" />
                <h2 className="text-sm font-semibold text-white">AI Engine &amp; Demo Controls</h2>
              </div>
              <p className="text-xs text-[#9296AD]">
                AI Status: <span className="text-white font-medium">{aiStatus.aiConfigured ? 'Gemini Connected' : 'Deterministic Local Fallback Active'}</span> ({aiStatus.model})
              </p>

              {user?.isDemo && (
                <div className="pt-1">
                  {!confirmReset ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="rounded-lg border border-[#F06C7A]/40 px-3.5 py-2 text-xs font-semibold text-[#F06C7A] hover:bg-[#F06C7A]/10"
                    >
                      Reset Demo Workspace Data
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await resetDemoWorkspace();
                          setConfirmReset(false);
                          setStatusMsg('Demo workspace reset to initial seed data.');
                        }}
                        className="rounded-lg bg-[#F06C7A] px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Confirm Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="rounded-lg border border-[#242847] px-3 py-1.5 text-xs text-[#9296AD]"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Audit Logs */}
        <div className="rounded-xl border border-[#242847] bg-[#12152B] p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Security &amp; Transaction Audit Logs</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#202442] text-[#9296AD]">
                  <th className="py-2 font-medium">Timestamp</th>
                  <th className="py-2 font-medium">User</th>
                  <th className="py-2 font-medium">Action</th>
                  <th className="py-2 font-medium">Entity</th>
                  <th className="py-2 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202442]">
                {auditLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 font-mono text-[#9296AD]">{new Date(l.createdAt).toLocaleString('en-IN')}</td>
                    <td className="py-2 text-white">{l.userName}</td>
                    <td className="py-2 font-mono text-[#A78BFA]">{l.action}</td>
                    <td className="py-2 text-[#9296AD]">{l.entityType}</td>
                    <td className="py-2 text-[#F5F5FA]">{l.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
