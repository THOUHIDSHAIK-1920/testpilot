import React, { useEffect, useState } from 'react';
import { Camera, CheckCircle2, Eye, RefreshCw, Sparkles, XCircle } from 'lucide-react';
import { api, artifactUrl } from '../api/client';
import type { VisualComparisonItem } from '../types';
import {
  EmptyState,
  ErrorBanner,
  GlassCard,
  LoadingSpinner,
  SectionHeader,
  StatusBadge,
} from '../components/ui/Primitives';

const SEAT_PRESETS = [
  { label: 'Default Clean Grid (0 selected)', seats: [] as string[] },
  { label: 'Select Seats E7 & E8 ($28.00)', seats: ['E7', 'E8'] },
  { label: 'Select Seats C1, C2, C3 ($42.00)', seats: ['C1', 'C2', 'C3'] },
];

export function VisualValidationPage({ onDataChanged }: { onDataChanged: () => void }) {
  const [showtimeId, setShowtimeId] = useState('ST-101');
  const [presetIdx, setPresetIdx] = useState(0);
  const [bugInjection, setBugInjection] = useState(false);

  const [results, setResults] = useState<VisualComparisonItem[]>([]);
  const [selected, setSelected] = useState<VisualComparisonItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  const loadResults = async (selectFirst = false) => {
    try {
      const data = await api.getVisualResults();
      setResults(data.results);
      if ((selectFirst || !selected) && data.results.length > 0) {
        setSelected(data.results[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load visual results.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadResults(true);
  }, []);

  const runValidation = async (updateBaseline: boolean) => {
    setError('');
    setRunning(true);
    try {
      const seats = SEAT_PRESETS[presetIdx]?.seats || [];
      const res = await api.validateVisual({
        showtimeId,
        seatsToSelect: seats,
        bugInjection,
        updateBaseline,
      });
      await loadResults(false);
      setSelected(res.result);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Visual validation run failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Visual Seat Map Validation"
        subtitle="Real Playwright screenshot pixelmatch comparison and 10x10 auditorium DOM invariant assertions."
        action={
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => void runValidation(true)}
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.08] disabled:opacity-50"
            >
              <Camera className="h-3.5 w-3.5 text-cyan-400" />
              Capture / Reset Baseline
            </button>
            <button
              onClick={() => void runValidation(false)}
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:from-indigo-500 hover:to-cyan-500 disabled:opacity-50"
            >
              <Eye className="h-3.5 w-3.5" />
              {running ? 'Capturing & Comparing...' : 'Run Visual Validation'}
            </button>
          </div>
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError('')} />

      {/* Controls */}
      <GlassCard className="p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs text-zinc-400">Showtime Auditorium</label>
            <select
              value={showtimeId}
              onChange={(e) => setShowtimeId(e.target.value)}
              className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 text-xs text-white"
            >
              <option value="ST-101">ST-101 — Interstellar Odyssey ($14/seat)</option>
              <option value="ST-201">ST-201 — Quantum Horizon ($12/seat)</option>
              <option value="ST-301">ST-301 — Neon Drift ($15/seat)</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-zinc-400">Seat Selection Scenario</label>
            <select
              value={presetIdx}
              onChange={(e) => setPresetIdx(Number(e.target.value))}
              className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 text-xs text-white"
            >
              {SEAT_PRESETS.map((p, idx) => (
                <option key={p.label} value={idx}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end pb-1.5">
            <label className="flex cursor-pointer items-center gap-2.5 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={bugInjection}
                onChange={(e) => setBugInjection(e.target.checked)}
                className="rounded border-zinc-700 bg-zinc-900 text-rose-500"
              />
              <span>Inject Seat Map Bugs (BUG-01 Booked Clickable + BUG-02 Wrong Price)</span>
            </label>
          </div>
        </div>
      </GlassCard>

      {loading ? (
        <LoadingSpinner label="Loading visual seat map validations..." />
      ) : results.length === 0 ? (
        <EmptyState
          icon={Eye}
          title="No Visual Seat Validations Yet"
          description="Click 'Run Visual Validation' to launch Playwright against the 10x10 seat grid, verify DOM invariants, and generate a baseline & pixel diff."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-4">
          {/* History sidebar */}
          <GlassCard className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Validation Runs</h3>
              <button onClick={() => void loadResults(false)} className="text-zinc-400 hover:text-white">
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-2">
              {results.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setSelected(r)}
                  className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                    selected?.id === r.id
                      ? 'border-indigo-500/40 bg-indigo-500/10'
                      : 'border-white/[0.06] bg-white/[0.02] hover:border-white/[0.12]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-white">{r.showtimeId}</span>
                    <StatusBadge status={r.status} />
                  </div>
                  <div className="mt-1 truncate text-[11px] text-zinc-300">{r.scenarioName}</div>
                  <div className="mt-1 flex justify-between font-mono text-[10px] text-zinc-500">
                    <span>Diff: {r.diffPercentage.toFixed(2)}%</span>
                    <span>Total: {r.actualTotalPrice}</span>
                  </div>
                </button>
              ))}
            </div>
          </GlassCard>

          {/* Main Comparison & DOM Assertions */}
          {selected && (
            <div className="space-y-5 lg:col-span-3">
              <GlassCard className="p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-white">{selected.scenarioName}</h3>
                    <p className="mt-0.5 font-mono text-xs text-zinc-400">
                      Available: {selected.availableCount} • Selected: {selected.selectedCount} • Booked:{' '}
                      {selected.bookedCount} • Price: {selected.actualTotalPrice} (Expected{' '}
                      {selected.expectedTotalPrice})
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 font-mono text-xs text-cyan-300">
                      Pixel Diff: {selected.diffPercentage.toFixed(2)}% ({selected.mismatchedPixels.toLocaleString()} px)
                    </span>
                    <StatusBadge status={selected.status} />
                  </div>
                </div>

                {/* 3-way Screenshot Comparison */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div className="rounded-xl border border-white/[0.08] bg-[#07080c] p-3">
                    <div className="mb-2 text-[11px] font-medium text-zinc-400">Baseline Screenshot</div>
                    <img
                      src={artifactUrl(selected.baselineScreenshotUrl)}
                      alt="Baseline seat map"
                      className="w-full rounded-lg border border-white/[0.06]"
                    />
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-[#07080c] p-3">
                    <div className="mb-2 text-[11px] font-medium text-zinc-400">Current Screenshot</div>
                    <img
                      src={artifactUrl(selected.currentScreenshotUrl)}
                      alt="Current seat map"
                      className="w-full rounded-lg border border-white/[0.06]"
                    />
                  </div>
                  <div className="rounded-xl border border-rose-500/20 bg-[#07080c] p-3">
                    <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-rose-300">
                      <span>Visual Diff Overlay</span>
                      <Sparkles className="h-3 w-3" />
                    </div>
                    <img
                      src={artifactUrl(selected.diffScreenshotUrl)}
                      alt="Visual pixel diff"
                      className="w-full rounded-lg border border-white/[0.06]"
                    />
                  </div>
                </div>
              </GlassCard>

              {/* DOM Assertions Table */}
              <GlassCard className="overflow-hidden">
                <div className="border-b border-white/[0.07] px-5 py-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                    Seat Map DOM Assertion Results
                  </h4>
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/[0.07] bg-white/[0.02] text-[10px] uppercase text-zinc-400">
                    <tr>
                      <th className="px-4 py-2.5">Assertion</th>
                      <th className="px-4 py-2.5">Expected</th>
                      <th className="px-4 py-2.5">Actual</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {selected.domAssertions.map((a, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-3 font-medium text-white">{a.name}</td>
                        <td className="px-4 py-3 font-mono text-zinc-300">{a.expected}</td>
                        <td className="px-4 py-3 font-mono text-zinc-300">{a.actual}</td>
                        <td className="px-4 py-3">
                          {a.passed ? (
                            <span className="inline-flex items-center gap-1 text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Passed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-rose-400">
                              <XCircle className="h-3.5 w-3.5" /> Failed
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </GlassCard>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
