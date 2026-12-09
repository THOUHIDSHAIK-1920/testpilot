import React, { useEffect, useState } from 'react';
import { Bug, Clock, Image as ImageIcon, Play, RefreshCw, Terminal, Wrench } from 'lucide-react';
import { api, artifactUrl } from '../api/client';
import type { TestResultItem, TestRunItem } from '../types';
import {
  EmptyState,
  ErrorBanner,
  GlassCard,
  LoadingSpinner,
  SectionHeader,
  StatusBadge,
} from '../components/ui/Primitives';

export function TestExecutionPage({ onDataChanged }: { onDataChanged: () => void }) {
  const [suiteMode, setSuiteMode] = useState<'all' | 'smoke' | 'regression' | 'manual' | 'generated'>('all');
  const [workers, setWorkers] = useState(4);
  const [retries, setRetries] = useState(0);
  const [locatorChange, setLocatorChange] = useState(false);
  const [bugInjection, setBugInjection] = useState(false);
  const [healingEnabled, setHealingEnabled] = useState(true);

  const [runs, setRuns] = useState<TestRunItem[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<number | null>(null);
  const [selectedRunDetails, setSelectedRunDetails] = useState<{
    run: TestRunItem;
    results: TestResultItem[];
    healingEvents: Array<Record<string, unknown>>;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  const loadRuns = async (autoSelectLatest = false) => {
    try {
      const data = await api.listRuns();
      setRuns(data.runs);
      if ((autoSelectLatest || !selectedRunId) && data.runs.length > 0) {
        setSelectedRunId(data.runs[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load runs.');
    } finally {
      setLoading(false);
    }
  };

  const loadRunDetails = async (runId: number) => {
    try {
      const details = await api.getRunDetails(runId);
      setSelectedRunDetails(details);
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    void loadRuns(true);
  }, []);

  useEffect(() => {
    if (selectedRunId) {
      void loadRunDetails(selectedRunId);
    }
  }, [selectedRunId]);

  // Poll live while selected run or any run is running
  useEffect(() => {
    const anyRunning = runs.some((r) => r.status === 'running' || r.status === 'queued');
    if (!anyRunning) return;

    const timer = setInterval(async () => {
      await loadRuns(false);
      if (selectedRunId) {
        await loadRunDetails(selectedRunId);
      }
      onDataChanged();
    }, 1500);

    return () => clearInterval(timer);
  }, [runs, selectedRunId]);

  const handleRun = async () => {
    setError('');
    setStarting(true);
    try {
      const res = await api.runTests({
        suiteMode,
        workers,
        retries,
        locatorChange,
        bugInjection,
        healingEnabled,
      });
      await loadRuns(false);
      setSelectedRunId(res.run.id);
      await loadRunDetails(res.run.id);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start Playwright run.');
    } finally {
      setStarting(false);
    }
  };

  const isRunning = runs.some((r) => r.status === 'running' || r.status === 'queued');

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Playwright Test Execution & Live Runner"
        subtitle="Trigger real parallel Playwright Chromium suites against CineBook Pro SUT with live log streaming and healing."
        action={
          <button
            onClick={() => void loadRuns(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError('')} />

      {/* Execution Control Bar */}
      <GlassCard className="p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1.5 block text-xs text-zinc-400">Suite Mode</label>
            <select
              value={suiteMode}
              onChange={(e) => setSuiteMode(e.target.value as typeof suiteMode)}
              className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 text-xs text-white"
            >
              <option value="all">All Suites (Manual + Generated)</option>
              <option value="smoke">Smoke Tests (@smoke)</option>
              <option value="regression">Regression Suite (@regression)</option>
              <option value="generated">Generated Specs Only</option>
              <option value="manual">Manual Baseline Specs Only</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-zinc-400">Parallel Workers</label>
            <select
              value={workers}
              onChange={(e) => setWorkers(Number(e.target.value))}
              className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 font-mono text-xs text-white"
            >
              {[1, 2, 3, 4].map((w) => (
                <option key={w} value={w}>
                  {w} Worker{w > 1 ? 's' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-zinc-400">Retries</label>
            <select
              value={retries}
              onChange={(e) => setRetries(Number(e.target.value))}
              className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 font-mono text-xs text-white"
            >
              {[0, 1, 2].map((r) => (
                <option key={r} value={r}>
                  {r} Retr{r === 1 ? 'y' : 'ies'}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2 pt-1 text-xs">
            <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={locatorChange}
                onChange={(e) => setLocatorChange(e.target.checked)}
                className="rounded border-zinc-700 bg-zinc-900 text-indigo-500"
              />
              <span>Locator-Change Mode (v2)</span>
            </label>
            <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={bugInjection}
                onChange={(e) => setBugInjection(e.target.checked)}
                className="rounded border-zinc-700 bg-zinc-900 text-rose-500"
              />
              <span>Bug-Injection Mode (8 Bugs)</span>
            </label>
          </div>

          <div className="flex flex-col justify-between gap-2">
            <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={healingEnabled}
                onChange={(e) => setHealingEnabled(e.target.checked)}
                className="rounded border-zinc-700 bg-zinc-900 text-cyan-500"
              />
              <span>ML Self-Healing Active</span>
            </label>
            <button
              onClick={handleRun}
              disabled={starting || isRunning}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20 hover:from-indigo-500 hover:to-cyan-500 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {isRunning ? 'Playwright Running...' : 'Run Playwright Tests'}
            </button>
          </div>
        </div>
      </GlassCard>

      {loading ? (
        <LoadingSpinner label="Loading execution runs..." />
      ) : runs.length === 0 ? (
        <EmptyState
          icon={Play}
          title="No Playwright Runs Yet"
          description="Select a suite mode above and click Run Playwright Tests to execute real browser automation against CineBook Pro."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Runs History Column */}
          <GlassCard className="p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">Execution History</h3>
            <div className="space-y-2">
              {runs.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setSelectedRunId(r.id)}
                  className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                    selectedRunId === r.id
                      ? 'border-indigo-500/40 bg-indigo-500/10'
                      : 'border-white/[0.06] bg-white/[0.02] hover:border-white/[0.12]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-white">{r.run_code}</span>
                    <StatusBadge status={r.status} />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-zinc-400">
                    <span>{r.suite_mode}</span>
                    <span className="font-mono">
                      {r.passed_tests}/{r.total_tests} passed • {(r.duration_ms / 1000).toFixed(1)}s
                    </span>
                  </div>
                  <div className="mt-1 flex gap-1.5 text-[10px]">
                    {Boolean(r.locator_change) && (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">Locator v2</span>
                    )}
                    {Boolean(r.bug_injection) && (
                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-300">8 Bugs</span>
                    )}
                    {!r.locator_change && !r.bug_injection && (
                      <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300">Clean Mode</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </GlassCard>

          {/* Selected Run Details & Console */}
          <div className="space-y-5 lg:col-span-2">
            {selectedRunDetails && (
              <>
                <GlassCard className="p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-base font-bold text-white">
                          {selectedRunDetails.run.run_code}
                        </span>
                        <StatusBadge status={selectedRunDetails.run.status} />
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-400">
                        Suite: {selectedRunDetails.run.suite_mode} • Workers: {selectedRunDetails.run.workers} •
                        Retries: {selectedRunDetails.run.retries}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs">
                      <span className="text-emerald-400 font-mono">
                        {selectedRunDetails.run.passed_tests} passed
                      </span>
                      <span className="text-rose-400 font-mono">
                        {selectedRunDetails.run.failed_tests} failed
                      </span>
                      <span className="inline-flex items-center gap-1 text-zinc-400 font-mono">
                        <Clock className="h-3.5 w-3.5" />
                        {(selectedRunDetails.run.duration_ms / 1000).toFixed(2)}s
                      </span>
                    </div>
                  </div>

                  {selectedRunDetails.run.error_message && (
                    <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                      {selectedRunDetails.run.error_message}
                    </div>
                  )}

                  {/* Test Results Table */}
                  {selectedRunDetails.results.length > 0 && (
                    <div className="max-h-96 overflow-y-auto rounded-xl border border-white/[0.06]">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 border-b border-white/[0.07] bg-[#14151c] text-[11px] uppercase text-zinc-400">
                          <tr>
                            <th className="px-3 py-2.5">Test</th>
                            <th className="px-3 py-2.5">Module</th>
                            <th className="px-3 py-2.5">Duration</th>
                            <th className="px-3 py-2.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {selectedRunDetails.results.map((res) => (
                            <tr key={res.id} className="hover:bg-white/[0.02]">
                              <td className="px-3 py-2.5">
                                <div className="font-medium text-zinc-100">{res.test_title}</div>
                                <div className="mt-0.5 font-mono text-[10px] text-zinc-500">{res.file_path}</div>
                                {res.error_message && (
                                  <div className="mt-1.5 rounded border border-rose-500/20 bg-rose-500/5 p-2 font-mono text-[11px] text-rose-300">
                                    {res.error_message.split('\n')[0]}
                                  </div>
                                )}
                                {res.screenshot_path && (
                                  <a
                                    href={artifactUrl(res.screenshot_path)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:underline"
                                  >
                                    <ImageIcon className="h-3 w-3" /> View Failure Screenshot
                                  </a>
                                )}
                              </td>
                              <td className="px-3 py-2.5 align-top">
                                <span className="rounded bg-white/[0.05] px-2 py-0.5 text-[11px] text-zinc-300">
                                  {res.module}
                                </span>
                                {res.detected_bug_id && (
                                  <div className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-rose-300">
                                    <Bug className="h-3 w-3" /> {res.detected_bug_id}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2.5 align-top font-mono text-zinc-400">
                                {(res.duration_ms / 1000).toFixed(2)}s
                              </td>
                              <td className="px-3 py-2.5 align-top">
                                <StatusBadge status={res.status} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {selectedRunDetails.healingEvents.length > 0 && (
                    <div className="mt-4 rounded-xl border border-cyan-500/20 bg-cyan-500/[0.04] p-3 text-xs">
                      <div className="flex items-center gap-2 font-semibold text-cyan-300">
                        <Wrench className="h-3.5 w-3.5" />
                        {selectedRunDetails.healingEvents.length} Locator Self-Healing Event(s) Recorded in Run
                      </div>
                    </div>
                  )}
                </GlassCard>

                {/* Raw Playwright Stdout Stream */}
                <GlassCard className="p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-zinc-300">
                    <Terminal className="h-3.5 w-3.5 text-cyan-400" />
                    Playwright Execution Output Log
                  </div>
                  <pre className="max-h-60 overflow-auto rounded-lg border border-white/[0.06] bg-[#07080c] p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
                    {selectedRunDetails.run.stdout_log || 'Waiting for Playwright output...'}
                  </pre>
                </GlassCard>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
