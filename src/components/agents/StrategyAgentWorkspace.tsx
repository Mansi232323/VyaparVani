import React from 'react';
import { ArrowRight, Volume2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatINR } from '../../utils/businessRules';
import type { DashboardSummary, ReorderRecommendation } from '../../types/index';

interface StrategyAgentWorkspaceProps {
  businessName: string;
  summary: DashboardSummary | null;
  recommendations: ReorderRecommendation[];
  strategyAnswer?: string | null;
  aiMode: 'gemini' | 'deterministic';
  onSpeak: (text: string) => void;
}

export function StrategyAgentWorkspace({
  businessName,
  summary,
  recommendations,
  strategyAnswer,
  aiMode,
  onSpeak,
}: StrategyAgentWorkspaceProps) {
  const actions: { title: string; detail: string; targetRoute: string; targetLabel: string }[] = [];

  if (summary && summary.overdueCustomers.length > 0) {
    const topOverdue = summary.overdueCustomers[0];
    actions.push({
      title: `Recover overdue udhaar from ${topOverdue.name}`,
      detail: `${formatINR(topOverdue.outstandingBalance)} pending across ${summary.overdueCustomers.length} credit accounts.`,
      targetRoute: '/app/agent/crm',
      targetLabel: 'Open CRM Agent',
    });
  }

  if (recommendations.length > 0) {
    const first = recommendations[0];
    actions.push({
      title: `Restock ${first.productName} (+${first.suggestedOrderQty} units)`,
      detail: `${recommendations.length} low-stock SKUs need replenishment (~${formatINR(recommendations.reduce((s, r) => s + r.estimatedCost, 0))} total).`,
      targetRoute: '/app/agent/stock',
      targetLabel: 'Open Stock Agent',
    });
  }

  actions.push({
    title: 'Review today counter cash & UPI settlements',
    detail: `Today's sales stand at ${formatINR(summary?.todaySales ?? 0)} with 30d estimated profit ${formatINR(summary?.estimatedProfit ?? 0)}.`,
    targetRoute: '/app/agent/finance',
    targetLabel: 'Open Finance Agent',
  });

  const executiveSummary =
    strategyAnswer ||
    `${businessName} brief: Today's sales are ${formatINR(summary?.todaySales ?? 0)}, 30-day revenue is ${formatINR(summary?.monthlyRevenue ?? 0)}, and estimated profit is ${formatINR(summary?.estimatedProfit ?? 0)}. Total udhaar receivable is ${formatINR(summary?.outstandingUdhaar ?? 0)} with ${recommendations.length} low-stock items flagged.`;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Grounded Executive Briefing */}
      <div className="xl:col-span-7 rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-mono text-[#D6B46A]">
              GROUNDED EXECUTIVE BRIEF · {aiMode === 'gemini' ? 'GEMINI 4 HYDROGEN + SQL' : 'DETERMINISTIC SQL'}
            </p>
            <h3 className="text-sm font-semibold text-white mt-0.5">Live Business Health Synthesis</h3>
          </div>
          <button
            type="button"
            onClick={() => onSpeak(executiveSummary)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#23284A] bg-[#090B18] px-3 py-1.5 text-xs font-medium text-[#A78BFA] hover:text-white"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Speak Briefing</span>
          </button>
        </div>

        <p className="text-sm text-[#F5F5FA] leading-relaxed bg-[#090B18] border border-[#23284A] rounded-lg p-4">
          {executiveSummary}
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-xs">
          <div>
            <p className="text-[#9296AD]">Today Sales</p>
            <p className="font-mono font-semibold text-white tabular-nums mt-0.5">{formatINR(summary?.todaySales ?? 0)}</p>
          </div>
          <div>
            <p className="text-[#9296AD]">30d Profit</p>
            <p className="font-mono font-semibold text-[#32C997] tabular-nums mt-0.5">{formatINR(summary?.estimatedProfit ?? 0)}</p>
          </div>
          <div>
            <p className="text-[#9296AD]">Udhaar Due</p>
            <p className="font-mono font-semibold text-[#D6B46A] tabular-nums mt-0.5">{formatINR(summary?.outstandingUdhaar ?? 0)}</p>
          </div>
          <div>
            <p className="text-[#9296AD]">Low Stock</p>
            <p className="font-mono font-semibold text-[#F3B64A] tabular-nums mt-0.5">{recommendations.length} SKUs</p>
          </div>
        </div>
      </div>

      {/* Priority Action Queue with Agent Handoffs */}
      <div className="xl:col-span-5 rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-white">Priority Action Plan</h3>
          <p className="text-xs text-[#9296AD]">Hand off each strategic recommendation directly to its specialist agent</p>
        </div>

        <div className="divide-y divide-[#202442]">
          {actions.map((act, idx) => (
            <div key={idx} className="py-3 space-y-1.5">
              <p className="text-xs font-semibold text-white">
                0{idx + 1}. {act.title}
              </p>
              <p className="text-xs text-[#9296AD]">{act.detail}</p>
              <Link
                to={act.targetRoute}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#A78BFA] hover:text-white"
              >
                <span>{act.targetLabel}</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
