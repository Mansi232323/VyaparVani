import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, MessageSquare, Mic, MicOff, RotateCcw, Star, Volume2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageVoiceTextBar, type LocalCommandResult } from '../components/PageVoiceTextBar';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { deriveFeedbackSentiment } from '../utils/upiUtils';
import { useVoiceEngine } from '../voice/useVoiceEngine';
import type { Customer, CustomerFeedback } from '../types/index';

type FeedbackFilter = 'all' | 'positive' | 'neutral' | 'negative' | 'open';

export function CustomerFeedbackPage() {
  const { activeBusiness, dataVersion, bumpDataVersion, language, isOffline } = useApp();

  const [feedbackList, setFeedbackList] = useState<CustomerFeedback[]>([]);
  const [stats, setStats] = useState({
    avgRating: 0,
    totalCount: 0,
    positiveCount: 0,
    neutralCount: 0,
    negativeCount: 0,
    openCount: 0,
  });
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FeedbackFilter>('all');

  // Form state
  const [customerId, setCustomerId] = useState('');
  const [customName, setCustomName] = useState('');
  const [rating, setRating] = useState(5);
  const [category, setCategory] = useState<'store' | 'delivery' | 'quality' | 'pricing' | 'service'>('service');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const {
    isListening: isDictating,
    startListening: startDictation,
    stopListening: stopDictation,
    speak,
  } = useVoiceEngine(language, (dictated) => {
    setComment((prev) => (prev.trim() ? `${prev.trim()} ${dictated}` : dictated));
  });

  const load = useCallback(async () => {
    if (!activeBusiness?.id) return;
    try {
      const [fbRes, custRes] = await Promise.all([
        api.getFeedback(activeBusiness.id),
        api.getCustomers(activeBusiness.id),
      ]);
      setFeedbackList(fbRes.feedback);
      setStats(fbRes.stats);
      setCustomers(custRes.customers);
    } catch {
      // ignore offline
    }
  }, [activeBusiness?.id]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness) return;
    setBanner(null);

    if (isOffline) {
      setBanner({ type: 'err', text: 'Feedback submission requires network connectivity.' });
      return;
    }
    if (!comment.trim()) {
      setBanner({ type: 'err', text: 'Please enter or dictate customer feedback comments.' });
      return;
    }

    const selectedCust = customers.find((c) => c.id === customerId);
    setSubmitting(true);
    try {
      const res = await api.createFeedback(activeBusiness.id, {
        customerId: selectedCust?.id || null,
        customerName: selectedCust?.name || customName.trim() || 'Walk-in Customer',
        rating,
        sentiment: deriveFeedbackSentiment(rating),
        category,
        comment: comment.trim(),
        source: 'manual',
      });
      setComment('');
      setCustomName('');
      setRating(5);
      setBanner({
        type: 'ok',
        text: `Saved ${res.feedback.rating}-star feedback for ${res.feedback.customerName}.`,
      });
      bumpDataVersion();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Unable to save feedback.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (item: CustomerFeedback) => {
    if (!activeBusiness) return;
    const nextStatus = item.status === 'open' ? 'resolved' : 'open';
    try {
      await api.updateFeedbackStatus(activeBusiness.id, item.id, nextStatus);
      setBanner({
        type: 'ok',
        text: `Marked ${item.customerName}'s feedback as ${nextStatus}.`,
      });
      bumpDataVersion();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Unable to update status.' });
    }
  };

  const handleLocalCommand = async (text: string): Promise<LocalCommandResult | null> => {
    const lower = text.toLowerCase();

    if (/\b(show|filter|dikhao)\s+(all|positive|neutral|negative|open)\b/i.test(lower)) {
      const nextFilter: FeedbackFilter = /\bnegative\b/i.test(lower)
        ? 'negative'
        : /\bpositive\b/i.test(lower)
        ? 'positive'
        : /\bneutral\b/i.test(lower)
        ? 'neutral'
        : /\bopen\b/i.test(lower)
        ? 'open'
        : 'all';
      setFilter(nextFilter);
      const matchingCount = feedbackList.filter((f) =>
        nextFilter === 'all'
          ? true
          : nextFilter === 'open'
          ? f.status === 'open'
          : f.sentiment === nextFilter,
      ).length;
      return {
        handled: true,
        message: `Showing ${matchingCount} ${nextFilter} feedback ${matchingCount === 1 ? 'entry' : 'entries'}.`,
      };
    }

    if (/\b(resolve|mark\s+resolved|close\s+latest)\b/i.test(lower) && activeBusiness) {
      const target = feedbackList.find((f) => f.status === 'open');
      if (!target) {
        return { handled: true, message: 'All customer feedback entries are already resolved.' };
      }
      await api.updateFeedbackStatus(activeBusiness.id, target.id, 'resolved');
      bumpDataVersion();
      return {
        handled: true,
        message: `Marked latest open feedback from ${target.customerName} as resolved.`,
      };
    }

    return null;
  };

  const filteredFeedback = useMemo(() => {
    return feedbackList.filter((f) => {
      if (filter === 'open' && f.status !== 'open') return false;
      if ((filter === 'positive' || filter === 'neutral' || filter === 'negative') && f.sentiment !== filter) {
        return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        f.customerName.toLowerCase().includes(q) ||
        f.comment.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
      );
    });
  }, [feedbackList, filter, search]);

  const positivePct = stats.totalCount > 0 ? Math.round((stats.positiveCount / stats.totalCount) * 100) : 0;

  return (
    <AppShell title="Customer Feedback (Voice & Text)" onSearchChange={setSearch} searchValue={search}>
      <div className="space-y-6">
        <PageVoiceTextBar
          title="Customer Feedback"
          placeholder="Speak or type e.g. 'Ramesh ne 5 star positive feedback diya: quick billing' or 'Show negative feedback'"
          quickPrompts={[
            'Ramesh ne 5 star positive feedback diya: fresh milk and fast billing',
            'Customer feedback summary batao',
            'Show negative feedback',
            'Mark latest resolved',
          ]}
          extraActions={
            <button
              type="button"
              onClick={() =>
                speak(
                  `You have ${stats.totalCount} reviews averaging ${stats.avgRating} out of 5 stars, with ${stats.openCount} open follow-ups.`,
                )
              }
              className="inline-flex items-center gap-1 rounded-lg border border-[#242847] bg-[#171A30] px-2.5 py-1 text-[11px] font-medium text-[#A78BFA] hover:text-white whitespace-nowrap shrink-0"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Hear Summary
            </button>
          }
          onLocalCommand={handleLocalCommand}
          onConfirmed={(outcome) => {
            setBanner({ type: 'ok', text: outcome.message });
          }}
        />

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4">
            <p className="text-xs text-[#9296AD]">Average Rating</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#F3B64A] tabular-nums">
              {stats.avgRating > 0 ? `${stats.avgRating} / 5` : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4">
            <p className="text-xs text-[#9296AD]">Total Reviews</p>
            <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
              {stats.totalCount}
            </p>
          </div>
          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4">
            <p className="text-xs text-[#9296AD]">Positive Score</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#32C997] tabular-nums">
              {positivePct}%
            </p>
          </div>
          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4">
            <p className="text-xs text-[#9296AD]">Open Follow-ups</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#F06C7A] tabular-nums">
              {stats.openCount}
            </p>
          </div>
        </div>

        {banner && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs ${
              banner.type === 'ok'
                ? 'border-[#32C997]/40 bg-[#32C997]/10 text-[#32C997]'
                : 'border-[#F06C7A]/40 bg-[#F06C7A]/10 text-[#F06C7A]'
            }`}
          >
            {banner.text}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Manual & Dictated Feedback Form */}
          <div className="lg:col-span-5 rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#8157FF]" />
              <h2 className="text-sm font-semibold text-white">Log Customer Feedback</h2>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label htmlFor="fb-customer" className="block text-xs text-[#9296AD] mb-1">
                  Select Customer
                </label>
                <select
                  id="fb-customer"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white focus:border-[#8157FF] focus:outline-none"
                >
                  <option value="">Walk-in / Type Custom Name</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {!customerId && (
                <div>
                  <label htmlFor="fb-custom-name" className="block text-xs text-[#9296AD] mb-1">
                    Customer Name
                  </label>
                  <input
                    id="fb-custom-name"
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="e.g. Meena Joshi or Walk-in Customer"
                    className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white focus:border-[#8157FF] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <span className="block text-xs text-[#9296AD] mb-1.5">Star Rating</span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((starVal) => (
                    <button
                      key={starVal}
                      type="button"
                      onClick={() => setRating(starVal)}
                      aria-label={`Rate ${starVal} ${starVal === 1 ? 'star' : 'stars'}`}
                      aria-pressed={rating === starVal}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-mono font-semibold transition-colors ${
                        starVal <= rating
                          ? 'border-[#F3B64A]/60 bg-[#F3B64A]/15 text-[#F3B64A]'
                          : 'border-[#242847] bg-[#090B18] text-[#9296AD] hover:text-white'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${starVal <= rating ? 'fill-[#F3B64A]' : ''}`} />
                      {starVal}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="fb-category" className="block text-xs text-[#9296AD] mb-1">
                  Feedback Area
                </label>
                <select
                  id="fb-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as typeof category)}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white focus:border-[#8157FF] focus:outline-none"
                >
                  <option value="service">Service &amp; Billing Speed</option>
                  <option value="quality">Product Quality &amp; Freshness</option>
                  <option value="pricing">Pricing &amp; Value</option>
                  <option value="delivery">Home Delivery</option>
                  <option value="store">Store Experience</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="fb-comment" className="text-xs text-[#9296AD]">
                    Customer Comment
                  </label>
                  <button
                    type="button"
                    onClick={isDictating ? stopDictation : () => void startDictation()}
                    aria-label={isDictating ? 'Stop feedback dictation' : 'Dictate feedback comment'}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                      isDictating
                        ? 'border-[#F06C7A] bg-[#F06C7A]/15 text-[#F06C7A]'
                        : 'border-[#8157FF]/40 bg-[#8157FF]/10 text-[#A78BFA] hover:text-white'
                    }`}
                  >
                    {isDictating ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
                    {isDictating ? 'Listening...' : 'Dictate'}
                  </button>
                </div>
                <textarea
                  id="fb-comment"
                  rows={3}
                  required
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Write or dictate what the customer liked or wants improved..."
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white focus:border-[#8157FF] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !comment.trim()}
                className="w-full rounded-lg bg-[#8157FF] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#6E44F2] disabled:opacity-50"
              >
                {submitting ? 'Saving Feedback...' : 'Save Customer Feedback'}
              </button>
            </form>
          </div>

          {/* Feedback Stream */}
          <div className="lg:col-span-7 rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">Feedback Stream</h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'positive', 'neutral', 'negative', 'open'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilter(tab)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium capitalize ${
                      filter === tab
                        ? 'border-[#8157FF] bg-[#8157FF]/20 text-white'
                        : 'border-[#242847] bg-[#090B18] text-[#9296AD] hover:text-white'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {filteredFeedback.length === 0 ? (
              <div className="rounded-lg border border-[#202442] bg-[#090B18] p-8 text-center text-xs text-[#9296AD]">
                No feedback entries match the current filter.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredFeedback.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-lg border border-[#202442] bg-[#090B18] p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-white">{item.customerName}</span>
                          <span className="text-[11px] font-mono text-[#9296AD] capitalize">
                            · {item.category}
                          </span>
                          <span className="text-[11px] font-mono text-[#A78BFA]">
                            · {item.source === 'voice' ? 'Voice Logged' : 'Manual'}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`h-3.5 w-3.5 ${
                                n <= item.rating ? 'fill-[#F3B64A] text-[#F3B64A]' : 'text-[#242847]'
                              }`}
                            />
                          ))}
                          <span
                            className={`ml-1.5 text-[11px] font-semibold capitalize ${
                              item.sentiment === 'positive'
                                ? 'text-[#32C997]'
                                : item.sentiment === 'negative'
                                ? 'text-[#F06C7A]'
                                : 'text-[#F3B64A]'
                            }`}
                          >
                            {item.sentiment}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            speak(`${item.customerName} gave ${item.rating} stars: ${item.comment}`)
                          }
                          aria-label={`Hear feedback from ${item.customerName}`}
                          className="inline-flex items-center gap-1 rounded border border-[#242847] bg-[#12152B] px-2 py-1 text-[11px] text-[#A78BFA] hover:text-white"
                        >
                          <Volume2 className="h-3 w-3" />
                          Hear
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(item)}
                          className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium ${
                            item.status === 'resolved'
                              ? 'border-[#32C997]/40 bg-[#32C997]/10 text-[#32C997]'
                              : 'border-[#F3B64A]/40 bg-[#F3B64A]/10 text-[#F3B64A] hover:bg-[#F3B64A]/20'
                          }`}
                        >
                          {item.status === 'resolved' ? (
                            <>
                              <RotateCcw className="h-3 w-3" />
                              Resolved
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3 w-3" />
                              Mark Resolved
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-[#E2E4F0]">{item.comment}</p>
                    <p className="text-[11px] font-mono text-[#9296AD]">
                      {new Date(item.createdAt).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
