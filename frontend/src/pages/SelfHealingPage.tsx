import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Search, Sliders, Wrench, XCircle } from 'lucide-react';
import { api } from '../api/client';
import type { HealingCandidate, HealingEventItem } from '../types';
import {
  EmptyState,
  ErrorBanner,
  GlassCard,
  LoadingSpinner,
  SectionHeader,
  StatTile,
  StatusBadge,
} from '../components/ui/Primitives';

const PROBE_PRESETS = [
  { label: 'Payment CTA (#pay-btn -> [data-testid="pay-now"])', pageName: 'Payment', locator: '#pay-btn' },
  { label: 'Login Submit (#login-submit)', pageName: 'Login', locator: '#login-submit' },
  { label: 'Proceed to Payment (#proceed-to-payment-btn)', pageName: 'SeatMap', locator: '#proceed-to-payment-btn' },
  { label: 'Seat E7 Button (#seat-E7)', pageName: 'SeatMap', locator: '#seat-E7' },
];

export function SelfHealingPage({ onDataChanged }: { onDataChanged: () => void }) {
  const [selectedPreset, setSelectedPreset] = useState(0);
  const [customLocator, setCustomLocator] = useState('#pay-btn');
  const [pageName, setPageName] = useState('Payment');
  const [threshold, setThreshold] = useState(0.42);
  const [clustering, setClustering] = useState<'agglomerative' | 'kmeans'>('agglomerative');

  const [history, setHistory] = useState<{
    summary: { total: number; healed: number; rejected: number; successRate: number; avgScore: number };
    events: HealingEventItem[];
  } | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<HealingEventItem | null>(null);

  const [loading, setLoading] = useState(true);
  const [probing, setProbing] = useState(false);
  const [error, setError] = useState('');

  const loadHistory = async () => {
    try {
      const data = await api.getHealingHistory();
      setHistory(data);
      if (!selectedEvent && data.events.length > 0) {
        setSelectedEvent(data.events[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load healing history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const handleProbe = async () => {
    setError('');
    setProbing(true);
    try {
      const res = await api.analyzeHealing({
        pageName,
        originalLocator: customLocator,
        threshold,
        clustering,
      });
      const data = await api.getHealingHistory();
      setHistory(data);
      const created = data.events.find((e) => e.id === res.id) || data.events[0] || null;
      setSelectedEvent(created);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Self-healing probe failed.');
    } finally {
      setProbing(false);
    }
  };

  const candidates: HealingCandidate[] = selectedEvent?.candidates || [];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="ML Self-Healing Locators"
        subtitle="TF-IDF vectorization, Cosine similarity, DOM tree path matching, and scikit-learn clustering repair broken selectors live."
      />

      <ErrorBanner message={error} onDismiss={() => setError('')} />

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Healing Attempts" value={history?.summary.total ?? 0} icon={Wrench} accent="indigo" />
        <StatTile label="Healed Successfully" value={history?.summary.healed ?? 0} icon={CheckCircle2} accent="emerald" />
        <StatTile label="Rejected / Unhealed" value={history?.summary.rejected ?? 0} icon={XCircle} accent="rose" />
        <StatTile
          label="Healing Success Rate"
          value={history && history.summary.total > 0 ? `${history.summary.successRate}%` : '—'}
          hint={history && history.summary.total > 0 ? `Avg Score: ${history.summary.avgScore}` : undefined}
          icon={Cpu}
          accent="cyan"
        />
      </div>

      {/* Live ML Self-Healing Probe Panel */}
      <GlassCard className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Live Locator Mutation & ML Healing Analyzer</h2>
            <p className="text-xs text-zinc-400">
              Extracts live DOM candidates from CineBook Pro in Locator-Change Mode (v2) and ranks replacements via
              FastAPI <code className="text-cyan-300">POST /heal</code>.
            </p>
          </div>
          <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 font-mono text-[11px] text-cyan-300">
            scikit-learn TF-IDF + Cosine
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs text-zinc-400">Target Preset</label>
            <select
              value={selectedPreset}
              onChange={(e) => {
                const idx = Number(e.target.value);
                setSelectedPreset(idx);
                setPageName(PROBE_PRESETS[idx].pageName);
                setCustomLocator(PROBE_PRESETS[idx].locator);
              }}
              className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 text-xs text-white"
            >
              {PROBE_PRESETS.map((p, i) => (
                <option key={p.label} value={i}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-zinc-400">Broken Original Locator</label>
            <input
              type="text"
              value={customLocator}
              onChange={(e) => setCustomLocator(e.target.value)}
              className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 font-mono text-xs text-rose-300"
            />
          </div>

          <div>
            <label className="mb-1.5 flex justify-between text-xs text-zinc-400">
              <span>Confidence Threshold</span>
              <span className="font-mono text-cyan-300">{threshold.toFixed(2)}</span>
            </label>
            <input
              type="range"
              min={0.15}
              max={0.95}
              step={0.01}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="mt-2 w-full accent-indigo-500"
            />
          </div>

          <div className="flex flex-col justify-between gap-2">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Clustering</label>
              <select
                value={clustering}
                onChange={(e) => setClustering(e.target.value as 'agglomerative' | 'kmeans')}
                className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-1.5 text-xs text-white"
              >
                <option value="agglomerative">Agglomerative Clustering</option>
                <option value="kmeans">K-Means Clustering</option>
              </select>
            </div>
            <button
              onClick={handleProbe}
              disabled={probing}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:from-indigo-500 hover:to-cyan-500 disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" />
              {probing ? 'Probing Live DOM...' : 'Probe & Heal Live Locator'}
            </button>
          </div>
        </div>
      </GlassCard>

      {loading ? (
        <LoadingSpinner label="Loading self-healing telemetry..." />
      ) : !history || history.events.length === 0 ? (
        <EmptyState
          icon={Sliders}
          title="No Self-Healing Events Recorded Yet"
          description="Click 'Probe & Heal Live Locator' above or run Playwright Tests with Locator-Change Mode enabled to inspect ML candidate scoring."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Healing History List */}
          <GlassCard className="p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">Healing History</h3>
            <div className="max-h-[520px] space-y-2 overflow-y-auto pr-1">
              {history.events.map((ev) => (
                <button
                  key={ev.id}
                  onClick={() => setSelectedEvent(ev)}
                  className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                    selectedEvent?.id === ev.id
                      ? 'border-indigo-500/40 bg-indigo-500/10'
                      : 'border-white/[0.06] bg-white/[0.02] hover:border-white/[0.12]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-white">{ev.pageName}</span>
                    <StatusBadge status={ev.status} />
                  </div>
                  <div className="mt-1.5 truncate font-mono text-[11px] text-rose-300">{ev.originalLocator}</div>
                  <div className="mt-0.5 truncate font-mono text-[11px] text-emerald-300">
                    → {ev.replacementLocator || 'Rejected (Below threshold)'}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-zinc-500">
                    <span>Score: {ev.similarityScore.toFixed(4)}</span>
                    <span>Threshold: {ev.thresholdUsed.toFixed(2)}</span>
                  </div>
                </button>
              ))}
            </div>
          </GlassCard>

          {/* Selected Healing Event + DOM Candidate Ranking */}
          <div className="space-y-5 lg:col-span-2">
            {selectedEvent && (
              <>
                <GlassCard className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-zinc-400">{selectedEvent.testTitle}</div>
                      <h3 className="mt-1 text-base font-semibold text-white">
                        {selectedEvent.pageName} :: {selectedEvent.logicalName}
                      </h3>
                    </div>
                    <StatusBadge status={selectedEvent.status} />
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.05] p-3">
                      <div className="text-[11px] text-zinc-400">Original Locator</div>
                      <div className="mt-1 break-all font-mono text-xs font-semibold text-rose-300">
                        {selectedEvent.originalLocator}
                      </div>
                    </div>
                    <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] p-3">
                      <div className="text-[11px] text-zinc-400">Replacement Locator</div>
                      <div className="mt-1 break-all font-mono text-xs font-semibold text-emerald-300">
                        {selectedEvent.replacementLocator || 'None (Threshold Not Met)'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/[0.05] p-3">
                      <div className="text-[11px] text-zinc-400">ML Similarity Score</div>
                      <div className="mt-1 font-mono text-lg font-bold text-cyan-300">
                        {selectedEvent.similarityScore.toFixed(4)}
                        <span className="ml-2 text-[11px] font-normal text-zinc-400">
                          (min {selectedEvent.thresholdUsed.toFixed(2)})
                        </span>
                      </div>
                    </div>
                  </div>
                </GlassCard>

                <GlassCard className="overflow-hidden">
                  <div className="border-b border-white/[0.07] px-5 py-3.5">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                      DOM Candidate Similarity Ranking ({candidates.length} Top Candidates)
                    </h4>
                  </div>
                  {candidates.length === 0 ? (
                    <div className="p-6 text-center text-xs text-zinc-500">
                      Candidate breakdown unavailable for this historical event. Run a live probe or new Playwright v2
                      run to inspect full candidate feature vectors.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-white/[0.07] bg-white/[0.02] text-[10px] uppercase text-zinc-400">
                          <tr>
                            <th className="px-4 py-2.5">Rank</th>
                            <th className="px-4 py-2.5">Candidate Selector</th>
                            <th className="px-4 py-2.5">Tag / Text</th>
                            <th className="px-4 py-2.5">TF-IDF</th>
                            <th className="px-4 py-2.5">Semantic</th>
                            <th className="px-4 py-2.5">Path</th>
                            <th className="px-4 py-2.5">Composite</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {candidates.map((c, idx) => (
                            <tr
                              key={`${c.selector}-${idx}`}
                              className={idx === 0 && selectedEvent.replacementLocator ? 'bg-emerald-500/[0.05]' : ''}
                            >
                              <td className="px-4 py-2.5 font-mono text-zinc-400">#{idx + 1}</td>
                              <td className="px-4 py-2.5 font-mono text-[11px] text-cyan-300">
                                {c.selector}
                                {c.parentPath && (
                                  <div className="mt-0.5 text-[10px] text-zinc-500">{c.parentPath}</div>
                                )}
                              </td>
                              <td className="px-4 py-2.5">
                                <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-zinc-200">
                                  &lt;{c.tag}&gt;
                                </span>
                                <span className="ml-1.5 text-zinc-300">{c.text || '—'}</span>
                              </td>
                              <td className="px-4 py-2.5 font-mono text-zinc-300">{c.tfidfScore.toFixed(3)}</td>
                              <td className="px-4 py-2.5 font-mono text-zinc-300">{c.semanticScore.toFixed(3)}</td>
                              <td className="px-4 py-2.5 font-mono text-zinc-300">{c.pathScore.toFixed(3)}</td>
                              <td className="px-4 py-2.5 font-mono font-bold text-white">{c.score.toFixed(4)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </GlassCard>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
