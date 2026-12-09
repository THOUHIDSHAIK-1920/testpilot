import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  Bug,
  CheckCircle2,
  Clock,
  Download,
  FileCode2,
  FileSpreadsheet,
  Layers,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Wrench,
  XCircle,
} from 'lucide-react';
import { apiUrl } from '../api/client';
import type { DashboardMetrics } from '../types';
import { EmptyState, GlassCard, SectionHeader, StatTile, StatusBadge } from '../components/ui/Primitives';

const TOOLTIP_STYLE = {
  backgroundColor: '#111218',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: '10px',
  fontSize: '12px',
  color: '#f4f4f5',
};

export function ReportsAnalyticsPage({ metrics }: { metrics: DashboardMetrics | null }) {
  if (!metrics || !metrics.hasExecutions) {
    return (
      <div className="space-y-6">
        <SectionHeader
          title="Reports & Quality Analytics"
          subtitle="Metrics, charts, and downloadable intelligence reports computed strictly from persisted SQLite executions."
        />
        <EmptyState
          icon={BarChart3}
          title="No Test Executions Yet"
          description="Analytics charts and quality KPIs populate automatically once at least one real Playwright run completes. No fabricated metrics are displayed."
        />
      </div>
    );
  }

  const k = metrics.kpis;
  const c = metrics.charts;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Reports & Quality Analytics"
        subtitle="Real-time metrics computed from SQLite test execution runs, healing events, visual checks, and RCA logs."
        action={
          <div className="flex flex-wrap gap-2">
            <a
              href={apiUrl('/api/reports/export/html')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
            >
              <FileCode2 className="h-3.5 w-3.5 text-indigo-400" /> HTML Report
            </a>
            <a
              href={apiUrl('/api/reports/export/json')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
            >
              <Download className="h-3.5 w-3.5 text-cyan-400" /> JSON Report
            </a>
            <a
              href={apiUrl('/api/reports/export/csv')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" /> CSV Report
            </a>
          </div>
        }
      />

      {/* All 10 Required KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatTile label="Total Test Cases" value={k.totalTestCases} icon={Sparkles} accent="indigo" />
        <StatTile label="Passed Tests" value={k.passedTests} icon={CheckCircle2} accent="emerald" />
        <StatTile label="Failed Tests" value={k.failedTests} icon={XCircle} accent="rose" />
        <StatTile label="Skipped Tests" value={k.skippedTests} icon={SkipForward} accent="amber" />
        <StatTile label="Automation Coverage" value={`${k.testAutomationCoverage}%`} icon={Layers} accent="cyan" />
        <StatTile
          label="Generation Accuracy"
          value={`${k.testCaseGenerationAccuracy}%`}
          icon={FileCode2}
          accent="indigo"
        />
        <StatTile
          label="Healing Success Rate"
          value={k.healingAttempts > 0 ? `${k.locatorHealingSuccessRate}%` : '—'}
          hint={`${k.healingSuccesses}/${k.healingAttempts} healed`}
          icon={Wrench}
          accent="violet"
        />
        <StatTile label="Defects Detected" value={k.defectsDetected} icon={Bug} accent="rose" />
        <StatTile
          label="Total Exec Duration"
          value={`${(k.totalExecutionDurationMs / 1000).toFixed(2)}s`}
          icon={Clock}
          accent="amber"
        />
        <StatTile
          label="Booking Workflow Rate"
          value={`${k.bookingWorkflowValidationRate}%`}
          icon={ShieldCheck}
          accent="emerald"
        />
      </div>

      {/* 6 Charts Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* 1. Pass vs Fail */}
        <GlassCard className="p-5">
          <h3 className="mb-4 text-sm font-semibold text-white">Pass vs Fail Distribution</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={c.passVsFail.filter((d) => d.value > 0)}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={58}
                  outerRadius={88}
                  paddingAngle={4}
                >
                  {c.passVsFail
                    .filter((d) => d.value > 0)
                    .map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        {/* 2. Test Execution History */}
        <GlassCard className="p-5">
          <h3 className="mb-4 text-sm font-semibold text-white">Test Execution History</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={c.executionHistory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="runCode" stroke="#a1a1aa" fontSize={11} />
                <YAxis stroke="#a1a1aa" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend />
                <Line type="monotone" dataKey="passed" stroke="#10b981" strokeWidth={2} name="Passed" />
                <Line type="monotone" dataKey="failed" stroke="#f43f5e" strokeWidth={2} name="Failed" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        {/* 3. Module-wise Coverage */}
        <GlassCard className="p-5">
          <h3 className="mb-4 text-sm font-semibold text-white">Module-wise Coverage & Results</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={c.moduleCoverage}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="module" stroke="#a1a1aa" fontSize={11} />
                <YAxis stroke="#a1a1aa" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend />
                <Bar dataKey="passed" fill="#10b981" radius={[4, 4, 0, 0]} name="Passed" />
                <Bar dataKey="failed" fill="#f43f5e" radius={[4, 4, 0, 0]} name="Failed" />
                <Bar dataKey="testCases" fill="#6366f1" radius={[4, 4, 0, 0]} name="Designed Cases" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        {/* 4. Failure Category Distribution */}
        <GlassCard className="p-5">
          <h3 className="mb-4 text-sm font-semibold text-white">Failure Category Distribution (RCA)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={c.failureDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="category" stroke="#a1a1aa" fontSize={10} />
                <YAxis stroke="#a1a1aa" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="count" fill="#8b5cf6" radius={[4, 4, 0, 0]} name="Failures" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        {/* 5. Locator Healing History */}
        <GlassCard className="p-5">
          <h3 className="mb-4 text-sm font-semibold text-white">Locator Healing History</h3>
          <div className="h-64">
            {c.healingHistory.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-zinc-500">
                No locator healing events recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={c.healingHistory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                  <XAxis dataKey="label" stroke="#a1a1aa" fontSize={11} />
                  <YAxis stroke="#a1a1aa" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend />
                  <Bar dataKey="attempts" fill="#6366f1" radius={[4, 4, 0, 0]} name="Attempts" />
                  <Bar dataKey="healed" fill="#06b6d4" radius={[4, 4, 0, 0]} name="Healed" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </GlassCard>

        {/* 6. Execution Time Comparison */}
        <GlassCard className="p-5">
          <h3 className="mb-4 text-sm font-semibold text-white">
            Execution Time Comparison (Automated vs Manual Estimate)
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={c.executionTimeComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="runCode" stroke="#a1a1aa" fontSize={11} />
                <YAxis stroke="#a1a1aa" fontSize={11} unit="s" />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend />
                <Bar dataKey="automatedSec" fill="#06b6d4" radius={[4, 4, 0, 0]} name="Playwright Automated (s)" />
                <Bar dataKey="manualEstimateSec" fill="#3f3f46" radius={[4, 4, 0, 0]} name="Manual Baseline Est (s)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>
      </div>

      {/* RandomForest ML Risk Predictions (when FastAPI service is online) */}
      {metrics.moduleRiskPredictions.length > 0 && (
        <GlassCard className="p-5">
          <h3 className="mb-3 text-sm font-semibold text-white">
            RandomForest ML Module Defect Risk Predictions
          </h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {metrics.moduleRiskPredictions.map((p) => (
              <div key={p.module} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-xs">
                <div className="font-medium text-white">{p.module}</div>
                <div className="mt-1 font-mono text-lg font-bold text-cyan-300">
                  {(p.bugProbability * 100).toFixed(0)}%
                </div>
                <div className="mt-1 text-[10px] text-zinc-400">Risk: {p.riskLevel}</div>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      {/* Recent Failures & Root-Cause Summaries */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <GlassCard className="p-5">
          <h3 className="mb-3 text-sm font-semibold text-white">Recent Failures</h3>
          {metrics.recentFailures.length === 0 ? (
            <div className="py-6 text-center text-xs text-zinc-500">Zero failures across executed runs.</div>
          ) : (
            <div className="space-y-2">
              {metrics.recentFailures.map((f) => (
                <div key={f.id} className="rounded-lg border border-rose-500/20 bg-rose-500/[0.04] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-white">{f.test_title}</span>
                    <StatusBadge status={f.module} />
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-rose-300">
                    {f.error_message.split('\n')[0]}
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard className="p-5">
          <h3 className="mb-3 text-sm font-semibold text-white">Root-Cause Summaries</h3>
          {metrics.recentRcaSummaries.length === 0 ? (
            <div className="py-6 text-center text-xs text-zinc-500">
              No root-cause summaries yet. Run Root-Cause Analysis on failed tests.
            </div>
          ) : (
            <div className="space-y-2">
              {metrics.recentRcaSummaries.map((r) => (
                <div key={r.id} className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-indigo-300">{r.failed_test_id}</span>
                    <StatusBadge status={r.severity} />
                  </div>
                  <div className="mt-1 text-zinc-200">{r.probable_root_cause}</div>
                  <div className="mt-1 text-[10px] text-zinc-500">
                    {r.failure_category} • {r.analysis_source}
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
