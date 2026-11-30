import React, { useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import type { OrchestratorResponse } from '../types/index';

const COPILOT_QUESTIONS = [
  'Give me an executive business summary with top risks and reorder priorities.',
  'Is hafte sabse zyada kya bika?',
  'Aaj ki total sales kitni hui?',
  'Which customers have overdue udhaar and what should I do next?',
  'What items are critically low in stock?',
];

export function CopilotPage() {
  const { activeBusiness, language } = useApp();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<{ q: string; res: OrchestratorResponse }[]>([]);

  const ask = async (qText: string) => {
    if (!activeBusiness || !qText.trim()) return;
    setLoading(true);
    try {
      const res = await api.sendVoiceCommand(activeBusiness.id, qText.trim(), language);
      setHistory((prev) => [{ q: qText.trim(), res }, ...prev]);
      setQuestion('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell title="AI Business Copilot">
      <div className="max-w-4xl space-y-6">
        <div className="rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#D6B46A]" />
            <h2 className="text-sm font-semibold text-white">Ask Your Business Strategy Copilot</h2>
          </div>
          <p className="text-xs text-[#9296AD]">
            Every answer is grounded in live SQLite figures from {activeBusiness?.name}. No fabricated numbers.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(question);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              aria-label="Ask a business question"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about sales trends, low stock, overdue udhaar, or profit..."
              className="flex-1 rounded-lg border border-[#242847] bg-[#090B18] px-3.5 py-2.5 text-sm text-white focus:border-[#8157FF] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !question.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#8157FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E44F2] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {loading ? 'Analyzing...' : 'Ask'}
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {COPILOT_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => ask(q)}
                className="rounded-md border border-[#242847] bg-[#171A30] px-2.5 py-1.5 text-xs text-[#A78BFA] hover:border-[#8157FF] hover:text-white text-left"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          {history.map((item, idx) => (
            <div key={idx} className="rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-3">
              <p className="text-xs font-semibold text-[#D6B46A]">You asked: {item.q}</p>
              <p className="text-sm leading-relaxed text-white">{item.res.displayText}</p>
              <div className="border-t border-[#202442] pt-2 text-[11px] text-[#9296AD]">
                Verified by {item.res.agentTrace.map((t) => t.agentName).join(' → ')} ({item.res.aiMode})
              </div>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
