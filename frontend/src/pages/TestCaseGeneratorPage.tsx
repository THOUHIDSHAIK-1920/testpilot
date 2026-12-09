import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api, apiUrl } from '../api/client';
import type { CompileValidationResponse, TestCaseItem } from '../types';
import {
  EmptyState,
  ErrorBanner,
  GlassCard,
  LoadingSpinner,
  SectionHeader,
  StatTile,
  StatusBadge,
} from '../components/ui/Primitives';

const PRESET_SCENARIO =
  'User logs in, selects a movie, chooses two seats E7 and E8, completes payment using a card and receives a booking confirmation.';

export function TestCaseGeneratorPage({ onDataChanged }: { onDataChanged: () => void }) {
  const [scenario, setScenario] = useState(PRESET_SCENARIO);
  const [appUrl, setAppUrl] = useState('http://127.0.0.1:3100');
  const [testingType, setTestingType] = useState('all');
  const [priority, setPriority] = useState('High');
  const [variations, setVariations] = useState(5);

  const [testCases, setTestCases] = useState<TestCaseItem[]>([]);
  const [lastScenarioId, setLastScenarioId] = useState<number | null>(null);
  const [generationNotice, setGenerationNotice] = useState<{
    source: string;
    usedFallback: boolean;
    reason?: string;
  } | null>(null);

  const [compileReport, setCompileReport] = useState<CompileValidationResponse | null>(null);
  const [activeCodeTab, setActiveCodeTab] = useState(0);

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [compiling, setCompiling] = useState(false);
  const [error, setError] = useState('');

  // Edit / Create modal state
  const [editingCase, setEditingCase] = useState<TestCaseItem | null>(null);
  const [creatingModal, setCreatingModal] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formModule, setFormModule] = useState('Confirmation');
  const [formType, setFormType] = useState<'Positive' | 'Negative' | 'Boundary'>('Positive');
  const [formPriority, setFormPriority] = useState<'High' | 'Medium' | 'Low'>('High');
  const [formPreconditions, setFormPreconditions] = useState('');
  const [formSteps, setFormSteps] = useState('');
  const [formExpected, setFormExpected] = useState('');

  const fetchCases = async () => {
    try {
      const data = await api.listTestCases();
      setTestCases(data.testCases);
      if (data.testCases.length > 0 && data.testCases[0].scenarioId) {
        setLastScenarioId(data.testCases[0].scenarioId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load test cases.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchCases();
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setGenerating(true);
    try {
      const res = await api.generateTestCases({
        scenario,
        appUrl,
        testingType,
        priority,
        variations,
      });
      setLastScenarioId(res.scenarioId);
      setGenerationNotice({
        source: res.source,
        usedFallback: res.usedFallback,
        reason: res.fallbackReason,
      });
      await fetchCases();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerate = async () => {
    if (!lastScenarioId) return;
    setError('');
    setGenerating(true);
    try {
      const res = await api.regenerateScenario(lastScenarioId);
      setLastScenarioId(res.scenarioId);
      setGenerationNotice({
        source: res.source,
        usedFallback: res.usedFallback,
        reason: res.fallbackReason,
      });
      await fetchCases();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Regeneration failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCompileSpecs = async () => {
    setError('');
    setCompiling(true);
    try {
      const res = await api.compileSpecs();
      setCompileReport(res);
      setActiveCodeTab(0);
      await fetchCases();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Compilation failed.');
    } finally {
      setCompiling(false);
    }
  };

  const handleDelete = async (id: number) => {
    setError('');
    try {
      await api.deleteTestCase(id);
      await fetchCases();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const openEdit = (tc: TestCaseItem) => {
    setEditingCase(tc);
    setCreatingModal(false);
    setFormTitle(tc.title);
    setFormModule(tc.module);
    setFormType(tc.testType);
    setFormPriority(tc.priority);
    setFormPreconditions(tc.preconditions);
    setFormSteps(tc.steps.join('\n'));
    setFormExpected(tc.expectedResult);
  };

  const openCreate = () => {
    setEditingCase(null);
    setCreatingModal(true);
    setFormTitle('');
    setFormModule('Confirmation');
    setFormType('Positive');
    setFormPriority('High');
    setFormPreconditions('CineBook Pro SUT is running and user alice@cinebook.com is registered.');
    setFormSteps('1. Login.\n2. Select movie and show.\n3. Select seats E7 and E8.\n4. Complete card payment.\n5. Verify booking confirmation.');
    setFormExpected('Booking ID starting with CB- is displayed.');
  };

  const saveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const payload = {
      title: formTitle,
      module: formModule,
      testType: formType,
      priority: formPriority,
      preconditions: formPreconditions,
      steps: formSteps
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      expectedResult: formExpected,
    };

    try {
      if (editingCase) {
        await api.updateTestCase(editingCase.id, payload);
      } else {
        await api.createTestCase(payload);
      }
      setEditingCase(null);
      setCreatingModal(false);
      await fetchCases();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  const validatedCount = testCases.filter((c) => c.tscValid && c.dryRunValid).length;
  const accuracyPct =
    testCases.some((c) => c.tscValid !== null) && testCases.length > 0
      ? ((validatedCount / testCases.length) * 100).toFixed(1)
      : '—';

  return (
    <div className="space-y-6">
      <SectionHeader
        title="AI Test Case Design & Playwright Spec Generator"
        subtitle="Convert plain-English booking scenarios into structured test cases and validated Playwright TypeScript specs."
        action={
          <div className="flex flex-wrap gap-2">
            <button
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
            >
              <Plus className="h-3.5 w-3.5" /> Add Case
            </button>
            <a
              href={apiUrl('/api/test-cases/export/json')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
            >
              <Download className="h-3.5 w-3.5 text-cyan-400" /> JSON
            </a>
            <a
              href={apiUrl('/api/test-cases/export/csv')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" /> CSV
            </a>
            <button
              onClick={handleCompileSpecs}
              disabled={compiling || testCases.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-cyan-500 disabled:opacity-50"
            >
              <Code2 className="h-3.5 w-3.5" />
              {compiling ? 'Compiling & Dry-Running...' : 'Generate & Validate Playwright Specs'}
            </button>
          </div>
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError('')} />

      {/* Scenario Input Card */}
      <GlassCard className="p-5">
        <form onSubmit={handleGenerate} className="space-y-4">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Plain-English Booking Testing Scenario
            </label>
            <button
              type="button"
              onClick={() => setScenario(PRESET_SCENARIO)}
              className="text-xs text-indigo-400 hover:text-indigo-300"
            >
              Load E7/E8 Booking Example
            </button>
          </div>

          <textarea
            rows={3}
            value={scenario}
            onChange={(e) => setScenario(e.target.value)}
            placeholder="Describe the movie booking scenario to test..."
            className="w-full rounded-xl border border-white/[0.09] bg-[#09090b] p-3.5 text-sm text-white placeholder-zinc-500 focus:border-indigo-500 focus:outline-none"
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Booking App URL / Environment</label>
              <input
                type="text"
                value={appUrl}
                onChange={(e) => setAppUrl(e.target.value)}
                className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 font-mono text-xs text-zinc-200 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Testing Type</label>
              <select
                value={testingType}
                onChange={(e) => setTestingType(e.target.value)}
                className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 text-xs text-zinc-200 focus:border-indigo-500 focus:outline-none"
              >
                <option value="all">All (Positive, Negative, Boundary)</option>
                <option value="positive">Positive Only</option>
                <option value="negative">Negative Only</option>
                <option value="boundary">Boundary Only</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 text-xs text-zinc-200 focus:border-indigo-500 focus:outline-none"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
                <option value="Mixed">Mixed</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Test Variations (1–10)</label>
              <input
                type="number"
                min={1}
                max={10}
                value={variations}
                onChange={(e) => setVariations(Math.max(1, Math.min(10, Number(e.target.value))))}
                className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 font-mono text-xs text-zinc-200 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={generating}
                className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {generating ? 'Generating Test Cases...' : 'Generate Test Cases'}
              </button>

              {lastScenarioId && (
                <button
                  type="button"
                  onClick={handleRegenerate}
                  disabled={generating}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                </button>
              )}
            </div>

            {generationNotice && (
              <div className="flex items-center gap-2 text-xs">
                <StatusBadge status={generationNotice.usedFallback ? 'Rule-Based Fallback' : generationNotice.source} />
                {generationNotice.reason && <span className="text-zinc-400">{generationNotice.reason}</span>}
              </div>
            )}
          </div>
        </form>
      </GlassCard>

      {/* Generation Accuracy Metrics */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile label="Total Generated Cases" value={testCases.length} icon={Sparkles} accent="indigo" />
        <StatTile label="Validated Runnable Specs" value={validatedCount} icon={CheckCircle2} accent="emerald" />
        <StatTile
          label="Generation Accuracy"
          value={accuracyPct === '—' ? '—' : `${accuracyPct}%`}
          hint="Valid runnable tests / Total tests × 100"
          icon={Code2}
          accent="cyan"
        />
      </div>

      {/* Compilation & Playwright Spec Code Inspector */}
      {compileReport && (
        <GlassCard className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Playwright Spec Validation & TypeScript Inspector
              </h2>
              <p className="text-xs text-zinc-400">
                Compiled with <code className="text-cyan-300">tsc --noEmit</code> and dry-run verified via{' '}
                <code className="text-cyan-300">playwright test --list</code> ({compileReport.validTests}/
                {compileReport.totalTests} valid = {compileReport.generationAccuracy}% accuracy)
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {compileReport.specs.map((sp, i) => (
                <button
                  key={sp.fileName}
                  onClick={() => setActiveCodeTab(i)}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition ${
                    activeCodeTab === i
                      ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200'
                      : 'border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:text-white'
                  }`}
                >
                  {sp.fileName}
                </button>
              ))}
            </div>
          </div>

          {compileReport.specs[activeCodeTab] && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <StatusBadge status={compileReport.specs[activeCodeTab].tscValid ? 'Valid tsc' : 'Failed tsc'} />
                <StatusBadge
                  status={
                    compileReport.specs[activeCodeTab].dryRunValid ? 'Valid Playwright --list' : 'Failed Dry-Run'
                  }
                />
                <span className="font-mono text-zinc-400">
                  Cases: {compileReport.specs[activeCodeTab].testCaseCodes.join(', ')}
                </span>
              </div>
              {compileReport.specs[activeCodeTab].error && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 font-mono text-xs text-rose-300">
                  {compileReport.specs[activeCodeTab].error}
                </div>
              )}
              <pre className="max-h-72 overflow-auto rounded-xl border border-white/[0.07] bg-[#07080c] p-4 font-mono text-xs leading-relaxed text-zinc-300">
                {compileReport.specs[activeCodeTab].code}
              </pre>
            </div>
          )}
        </GlassCard>
      )}

      {/* Test Cases List */}
      {loading ? (
        <LoadingSpinner label="Loading test cases..." />
      ) : testCases.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No Test Cases Yet"
          description="Enter a plain-English movie booking scenario above and click Generate Test Cases to populate your test repository."
        />
      ) : (
        <GlassCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/[0.07] bg-white/[0.02] text-[11px] uppercase tracking-wider text-zinc-400">
                <tr>
                  <th className="px-4 py-3">Test ID</th>
                  <th className="px-4 py-3">Title & Steps</th>
                  <th className="px-4 py-3">Type / Priority</th>
                  <th className="px-4 py-3">Expected / Actual</th>
                  <th className="px-4 py-3">Source & Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {testCases.map((tc) => (
                  <tr key={tc.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3.5 align-top font-mono font-semibold text-indigo-300">
                      {tc.testCode}
                      <div className="mt-1 text-[10px] font-normal text-zinc-500">{tc.module}</div>
                    </td>
                    <td className="max-w-md px-4 py-3.5 align-top">
                      <div className="font-medium text-white">{tc.title}</div>
                      <div className="mt-1 text-[11px] text-zinc-500">
                        <span className="text-zinc-400">Pre:</span> {tc.preconditions}
                      </div>
                      <ol className="mt-1.5 list-decimal pl-4 text-[11px] text-zinc-400 space-y-0.5">
                        {tc.steps.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ol>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <div className="space-y-1.5">
                        <span className="inline-block rounded border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 text-[11px] text-zinc-200">
                          {tc.testType}
                        </span>
                        <div className="text-[11px] text-zinc-400">Priority: {tc.priority}</div>
                      </div>
                    </td>
                    <td className="max-w-xs px-4 py-3.5 align-top">
                      <div className="text-zinc-300">{tc.expectedResult}</div>
                      {tc.actualResult && (
                        <div className="mt-1.5 rounded bg-white/[0.03] px-2 py-1 font-mono text-[11px] text-zinc-400">
                          Actual: {tc.actualResult}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top space-y-1.5">
                      <StatusBadge status={tc.status} />
                      <div className="text-[10px] text-zinc-500">{tc.generationSource}</div>
                      {tc.tscValid !== null && (
                        <div className="font-mono text-[10px] text-cyan-400">
                          {tc.tscValid && tc.dryRunValid ? 'tsc + dry-run OK' : 'Compile check failed'}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          onClick={() => openEdit(tc)}
                          className="rounded-lg border border-white/[0.08] p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-white"
                          title="Edit test case"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => void handleDelete(tc.id)}
                          className="rounded-lg border border-white/[0.08] p-1.5 text-zinc-400 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                          title="Delete test case"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      {/* Edit / Create Modal */}
      {(editingCase || creatingModal) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-2xl border border-white/[0.1] bg-[#111218] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">
                {editingCase ? `Edit ${editingCase.testCode}` : 'Create Custom Test Case'}
              </h3>
              <button
                onClick={() => {
                  setEditingCase(null);
                  setCreatingModal(false);
                }}
                className="text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={saveModal} className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block text-zinc-400">Title</label>
                <input
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#09090b] px-3 py-2 text-white"
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-zinc-400">Module</label>
                  <select
                    value={formModule}
                    onChange={(e) => setFormModule(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#09090b] px-2.5 py-2 text-white"
                  >
                    {['Login', 'MovieList', 'MovieDetails', 'Showtime', 'SeatMap', 'Payment', 'Confirmation'].map(
                      (m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-zinc-400">Type</label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as 'Positive' | 'Negative' | 'Boundary')}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#09090b] px-2.5 py-2 text-white"
                  >
                    <option value="Positive">Positive</option>
                    <option value="Negative">Negative</option>
                    <option value="Boundary">Boundary</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-zinc-400">Priority</label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as 'High' | 'Medium' | 'Low')}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#09090b] px-2.5 py-2 text-white"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-zinc-400">Preconditions</label>
                <input
                  value={formPreconditions}
                  onChange={(e) => setFormPreconditions(e.target.value)}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#09090b] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-zinc-400">Execution Steps (one per line)</label>
                <textarea
                  rows={4}
                  value={formSteps}
                  onChange={(e) => setFormSteps(e.target.value)}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#09090b] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-zinc-400">Expected Result</label>
                <input
                  required
                  value={formExpected}
                  onChange={(e) => setFormExpected(e.target.value)}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#09090b] px-3 py-2 text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingCase(null);
                    setCreatingModal(false);
                  }}
                  className="rounded-lg border border-white/[0.1] px-3.5 py-2 text-zinc-300"
                >
                  Cancel
                </button>
                <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
