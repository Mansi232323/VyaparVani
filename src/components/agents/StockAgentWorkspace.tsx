import React from 'react';
import { Mic, Volume2 } from 'lucide-react';
import { formatINR } from '../../utils/businessRules';
import type { Product, ReorderRecommendation } from '../../types/index';

interface StockAgentWorkspaceProps {
  products: Product[];
  recommendations: ReorderRecommendation[];
  onTriggerVoiceCommand: (cmd: string) => void;
  onSpeak: (text: string) => void;
}

export function StockAgentWorkspace({
  products,
  recommendations,
  onTriggerVoiceCommand,
  onSpeak,
}: StockAgentWorkspaceProps) {
  const totalReorderCost = recommendations.reduce((sum, r) => sum + r.estimatedCost, 0);
  const urgentCount = recommendations.filter((r) => r.urgency === 'critical' || r.urgency === 'high').length;

  const speakStockBrief = () => {
    if (recommendations.length === 0) {
      onSpeak(`Sabhi ${products.length} items ka stock sufficient hai.`);
      return;
    }
    const top = recommendations
      .slice(0, 3)
      .map((r) => `${r.productName}: ${r.currentStock} bacha hai, ${r.suggestedOrderQty} order karein`)
      .join('. ');
    onSpeak(`${recommendations.length} items low stock mein hain. ${top}.`);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#23284A] bg-[#10142A] p-4">
          <p className="text-xs text-[#9296AD]">Active Catalogue SKUs</p>
          <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">{products.length}</p>
          <button
            type="button"
            onClick={speakStockBrief}
            className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#A78BFA] hover:text-white"
          >
            <Volume2 className="h-3 w-3" />
            <span>Speak Stock Briefing</span>
          </button>
        </div>

        <div className="rounded-xl border border-[#23284A] bg-[#10142A] p-4">
          <p className="text-xs text-[#9296AD]">Low-Stock SKUs</p>
          <p className={`mt-1 font-display text-2xl font-bold tabular-nums ${recommendations.length > 0 ? 'text-[#F3B64A]' : 'text-[#32C997]'}`}>
            {recommendations.length}
          </p>
          <p className="text-[11px] text-[#9296AD] mt-1 tabular-nums">
            {urgentCount} urgent / critical items
          </p>
        </div>

        <div className="rounded-xl border border-[#23284A] bg-[#10142A] p-4">
          <p className="text-xs text-[#9296AD]">Estimated Reorder Budget</p>
          <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {formatINR(totalReorderCost)}
          </p>
          <button
            type="button"
            onClick={() =>
              onTriggerVoiceCommand('Stock kam hai aur supplier ko order bhejne ke liye message bana do')
            }
            className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#32C997] hover:underline"
          >
            <Mic className="h-3 w-3" />
            <span>Draft Supplier Order by Voice</span>
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-[#23284A] bg-[#10142A] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">14-Day Velocity &amp; Reorder Intelligence</h3>
            <p className="text-xs text-[#9296AD]">
              Calculated from real daily sales velocity and current warehouse stock
            </p>
          </div>
          <span className="text-xs font-mono text-[#9296AD] tabular-nums">
            {recommendations.length} reorder candidates
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#202442] text-left text-[#9296AD]">
                <th className="py-2 pr-3 font-medium">Product</th>
                <th className="py-2 pr-3 font-medium text-right">On Hand</th>
                <th className="py-2 pr-3 font-medium text-right">Daily Velocity</th>
                <th className="py-2 pr-3 font-medium text-right">Days Cover</th>
                <th className="py-2 pr-3 font-medium text-right">Suggested Order</th>
                <th className="py-2 pr-3 font-medium text-right">Est. Cost</th>
                <th className="py-2 text-right font-medium">Urgency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#202442]">
              {recommendations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-[#32C997]">
                    All active products are comfortably above minimum stock thresholds.
                  </td>
                </tr>
              ) : (
                recommendations.map((r) => (
                  <tr key={r.productId} className="hover:bg-[#151935]/60">
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-white">{r.productName}</p>
                      <p className="text-[11px] text-[#9296AD]">{r.unit}</p>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-white tabular-nums">
                      {r.currentStock} / {r.minStockLevel}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-[#9296AD] tabular-nums">
                      {r.dailyVelocity.toFixed(1)}/day
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-white tabular-nums">
                      {r.daysRemaining}d
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono font-semibold text-[#60A5FA] tabular-nums">
                      +{r.suggestedOrderQty}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-white tabular-nums">
                      {formatINR(r.estimatedCost)}
                    </td>
                    <td className="py-2.5 text-right font-mono uppercase text-[11px]">
                      <span
                        className={
                          r.urgency === 'critical'
                            ? 'text-[#F06C7A]'
                            : r.urgency === 'high'
                            ? 'text-[#F3B64A]'
                            : 'text-[#32C997]'
                        }
                      >
                        {r.urgency}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
