import React, { useEffect, useState } from 'react';
import { Bug, Cpu, Image as ImageIcon, PlayCircle, Sparkles } from 'lucide-react';
import { api, artifactUrl } from '../api/client';
import type { RcaReportItem, TestRunItem } from '../types';
import {
  EmptyState,
  ErrorBanner,
  GlassCard,
  LoadingSpinner,
  SectionHeader,
  StatusBadge,
} from '../components/ui/Primitives';

const CATEGORIES = [
  'All',
  'Locator change',
  'Application bug',
  'Data issue',
  'Timing issue',
  'Environment issue',
] as const;

export function RootCauseAnalysisPage({ onDataChanged }: { onDataChanged: () => void }) {
  const [reports, setReports] = useState<RcaReportItem[]>([]);
  const [failedRuns, setFailedRuns] = useState<TestRunItem[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<number | ''>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [selectedReport, setSelectedReport] = useState<RcaReportItem | null>(null);
  const [logTab, setLogTab] = useState<'stack' | 'console' | 'network' | 'dom'>('stack');

  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = async () => {
    try {
      const [rcaRes, runsRes] = await Promise.all([api.getRcaReports(), api.listRuns()]);
      setReports(rcaRes.reports);
      const withFailures = runsRes.runs.filter((r) => r.failed_tests > 0);
      setFailedRuns(withFailures);
      if (!selectedRunId && withFailures.length > 0) {
        setSelectedRunId(withFailures[0].id);
      }
      if (!selectedReport && rcaRes.reports.length > 0) {
        setSelectedReport(rcaRes.reports[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load RCA workspace.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleAnalyze = async () => {
    setError('');
    setMessage('');
    setAnalyzing(true);
    try {
      const res = await api.analyzeRca({
        runId: selectedRunId ? Number(selectedRunId) : undefined,
      });
      if (res.analyzedCount === 0) {
        setMessage(res.message || 'No failures available to analyze. Run Playwright with Bug-Injection Mode first.');
      } else {
        setMessage(`Analyzed ${res.analyzedCount} failure(s) via ${res.source}.`);
      }
      const fresh = await api.getRcaReports();
      setReports(fresh.reports);
      if (fresh.reports.length > 0) {
        setSelectedReport(fresh.reports[0]);
      }
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Root-cause analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const filtered =
    categoryFilter === 'All' ? reports : reports.filter((r) => r.failureCategory === categoryFilter);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="AI Root-Cause Analysis (RCA)"
        subtitle="Automatically inspect Playwright error stacks, console logs, network traffic, and DOM diffs to classify defects and suggest fixes."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {failedRuns.length > 0 && (
              <select
                value={selectedRunId}
                onChange={(e) => setSelectedRunId(e.target.value ? Number(e.target.value) : '')}
                className="rounded-lg border border-white/[0.09] bg-[#111218] px-3 py-2 text-xs text-white"
              >
                {failedRuns.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.run_code} ({r.failed_tests} failures)
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={handleAnalyze}
              disabled={analyzing}
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {analyzing ? 'Analyzing Failures...' : 'Analyze Run Failures'}
            </button>
          </div>
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError('')} />
      {message && (
        <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-2.5 text-xs text-indigo-200">
          {message}
        </div>
      )}

      {/* 5 Category Breakdown */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {CATEGORIES.map((cat) => {
          const count = cat === 'All' ? reports.length : reports.filter((r) => r.failureCategory === cat).length;
          const active = categoryFilter === cat;
          return (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-xl border p-3 text-left transition ${
                active
                  ? 'border-indigo-500/50 bg-indigo-500/15 text-white'
                  : 'border-white/[0.07] bg-[#111218]/90 text-zinc-400 hover:border-white/[0.14]'
              }`}
            >
              <div className="text-[11px]">{cat}</div>
              <div className="mt-1 font-mono text-xl font-bold text-white">{count}</div>
            </button>
          );
        })}
      </div>

      {loading ? (
        <LoadingSpinner label="Loading root-cause analysis reports..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Cpu}
          title="No Root-Cause Reports Available"
          description="Trigger a failed run (for example, enable Bug-Injection Mode in Test Execution) and click 'Analyze Run Failures' to classify failures with AI / deterministic RCA."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Failures List */}
          <GlassCard className="p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Analyzed Failures ({filtered.length})
            </h3>
            <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1">
              {filtered.map((rep) => (
                <button
                  key={rep.id}
                  onClick={() => setSelectedReport(rep)}
                  className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                    selectedReport?.id === rep.id
                      ? 'border-indigo-500/40 bg-indigo-500/10'
                      : 'border-white/[0.06] bg-white/[0.02] hover:border-white/[0.12]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-indigo-300">{rep.failedTestId}</span>
                    <StatusBadge status={rep.severity} />
                  </div>
                  <div className="mt-1 line-clamp-2 font-medium text-white">{rep.testTitle}</div>
                  <div className="mt-2 flex items-center justify-between text-[10px]">
                    <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-zinc-300">{rep.failureCategory}</span>
                    <span className="text-zinc-500">{rep.analysisSource}</span>
                  </div>
                </button>
              ))}
            </div>
          </GlassCard>

          {/* Selected RCA Detail */}
          {selectedReport && (
            <div className="space-y-5 lg:col-span-2">
              <GlassCard className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-indigo-300">
                        {selectedReport.failedTestId}
                      </span>
                      <span className="rounded bg-white/[0.06] px-2 py-0.5 text-[11px] text-zinc-300">
                        {selectedReport.module}
                      </span>
                      {selectedReport.linkedBugId && (
                        <span className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 font-mono text-[11px] text-rose-300">
                          <Bug className="h-3 w-3" /> {selectedReport.linkedBugId}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-base font-semibold text-white">{selectedReport.testTitle}</h3>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <StatusBadge status={selectedReport.severity} />
                    <StatusBadge status={selectedReport.analysisSource} />
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                    <div className="text-[11px] uppercase tracking-wider text-zinc-400">Failure Category</div>
                    <div className="mt-1 text-sm font-semibold text-cyan-300">{selectedReport.failureCategory}</div>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                    <div className="text-[11px] uppercase tracking-wider text-zinc-400">Confidence Score</div>
                    <div className="mt-1 font-mono text-sm font-semibold text-emerald-300">
                      {(selectedReport.confidence * 100).toFixed(0)}%
                    </div>
                  </div>
                </div>

                <div className="mt-4 space-y-3 text-xs">
                  <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.04] p-3.5">
                    <div className="font-semibold text-rose-300">Error Description</div>
                    <p className="mt-1 font-mono text-zinc-200">{selectedReport.errorDescription}</p>
                  </div>

                  <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.04] p-3.5">
                    <div className="font-semibold text-amber-300">Probable Root Cause</div>
                    <p className="mt-1 leading-relaxed text-zinc-200">{selectedReport.probableRootCause}</p>
                  </div>

                  <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-3.5">
                    <div className="font-semibold text-emerald-300">Suggested Fix</div>
                    <p className="mt-1 leading-relaxed text-zinc-200">{selectedReport.suggestedFix}</p>
                  </div>
                </div>

                {selectedReport.relatedLog.screenshotUrl && (
                  <div className="mt-4">
                    <a
                      href={artifactUrl(selectedReport.relatedLog.screenshotUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-cyan-400 hover:underline"
                    >
                      <ImageIcon className="h-3.5 w-3.5" /> Open Failure Screenshot
                    </a>
                  </div>
                )}
              </GlassCard>

              {/* Related Execution Logs */}
              <GlassCard className="p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                    <PlayCircle className="h-3.5 w-3.5 text-indigo-400" /> Related Execution Telemetry
                  </div>
                  <div className="flex gap-1.5 text-[11px]">
                    {(['stack', 'console', 'network', 'dom'] as const).map((t) => (
                      <button
                        key={t}
                        onClick={() => setLogTab(t)}
                        className={`rounded-md px-2.5 py-1 uppercase transition ${
                          logTab === t ? 'bg-indigo-500/20 text-indigo-200' : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <pre className="max-h-60 overflow-auto rounded-lg border border-white/[0.06] bg-[#07080c] p-3 font-mono text-[11px] text-zinc-300">
                  {logTab === 'stack' && (selectedReport.relatedLog.stack || selectedReport.relatedLog.error || 'No stack trace captured.')}
                  {logTab === 'console' &&
                    (selectedReport.relatedLog.consoleLogs?.length
                      ? selectedReport.relatedLog.consoleLogs.map((c) => `[${c.type}] ${c.text}`).join('\n')
                      : 'No browser console logs captured.')}
                  {logTab === 'network' &&
                    (selectedReport.relatedLog.networkLogs?.length
                      ? selectedReport.relatedLog.networkLogs
                          .map((n) => `${n.method} ${n.url} -> HTTP ${n.status}`)
                          .join('\n')
                      : 'No API network logs captured.')}
                  {logTab === 'dom' && (selectedReport.relatedLog.domDiff || 'No DOM snapshot diff captured.')}
                </pre>
              </GlassCard>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
