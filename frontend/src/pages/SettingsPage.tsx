import React, { useEffect, useState } from 'react';
import { CheckCircle2, Database, KeyRound, RotateCcw, Save, Sliders, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import type { LlmStatus } from '../types';
import { ErrorBanner, GlassCard, LoadingSpinner, SectionHeader, StatusBadge } from '../components/ui/Primitives';

export function SettingsPage({ onDataChanged }: { onDataChanged: () => void }) {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [llmStatus, setLlmStatus] = useState<LlmStatus | null>(null);
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [openaiApiKey, setOpenaiApiKey] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadSettings = async () => {
    try {
      const res = await api.getSettings();
      setSettings(res.settings);
      setLlmStatus(res.llmStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings();
  }, []);

  const updateField = (key: string, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const res = await api.saveSettings({
        settings,
        geminiApiKey: geminiApiKey.trim() || undefined,
        openaiApiKey: openaiApiKey.trim() || undefined,
      });
      setLlmStatus(res.llmStatus);
      setGeminiApiKey('');
      setOpenaiApiKey('');
      setNotice('Settings saved securely on backend server.');
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetSut = async () => {
    setError('');
    setNotice('');
    try {
      await api.resetSut();
      setNotice('Demo CineBook Pro SUT database restored to baseline seed.');
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset SUT.');
    }
  };

  const handleClearHistory = async () => {
    setError('');
    setNotice('');
    try {
      await api.resetHistory();
      setNotice('Cleared all stored test cases, execution runs, healing events, visual checks, and RCA logs.');
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset framework history.');
    }
  };

  if (loading) return <LoadingSpinner label="Loading framework settings..." />;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Framework Settings & Configuration"
        subtitle="Configure LLM providers, self-healing ML thresholds, Playwright defaults, and Demo SUT state."
      />

      <ErrorBanner message={error} onDismiss={() => setError('')} />
      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{notice}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-5">
        {/* LLM Provider Card */}
        <GlassCard className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-indigo-400" />
              <h2 className="text-sm font-semibold text-white">LLM Provider Configuration (Server-Side Only)</h2>
            </div>
            {llmStatus && <StatusBadge status={llmStatus.sourceLabel} />}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Active Provider</label>
              <select
                value={settings.llm_provider || 'fallback'}
                onChange={(e) => updateField('llm_provider', e.target.value)}
                className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 text-xs text-white"
              >
                <option value="fallback">Deterministic / Rule-Based Fallback</option>
                <option value="gemini">Google Gemini API</option>
                <option value="openai">OpenAI Chat Completions API</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Gemini Model</label>
              <input
                type="text"
                value={settings.gemini_model || 'gemini-2.0-flash'}
                onChange={(e) => updateField('gemini_model', e.target.value)}
                className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 font-mono text-xs text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">OpenAI Model</label>
              <input
                type="text"
                value={settings.openai_model || 'gpt-4o-mini'}
                onChange={(e) => updateField('openai_model', e.target.value)}
                className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 font-mono text-xs text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 flex justify-between text-xs text-zinc-400">
                <span>Gemini API Key (Write-Only)</span>
                <span className={llmStatus?.hasGeminiKey ? 'text-emerald-400' : 'text-zinc-500'}>
                  {llmStatus?.hasGeminiKey ? 'Configured' : 'Not set'}
                </span>
              </label>
              <input
                type="password"
                placeholder="Paste new GEMINI_API_KEY to update..."
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 font-mono text-xs text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 flex justify-between text-xs text-zinc-400">
                <span>OpenAI API Key (Write-Only)</span>
                <span className={llmStatus?.hasOpenAiKey ? 'text-emerald-400' : 'text-zinc-500'}>
                  {llmStatus?.hasOpenAiKey ? 'Configured' : 'Not set'}
                </span>
              </label>
              <input
                type="password"
                placeholder="Paste new OPENAI_API_KEY to update..."
                value={openaiApiKey}
                onChange={(e) => setOpenaiApiKey(e.target.value)}
                className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 font-mono text-xs text-white"
              />
            </div>
          </div>
        </GlassCard>

        {/* ML Self-Healing & Execution Defaults */}
        <GlassCard className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <Sliders className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-white">Self-Healing ML & Playwright Defaults</h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1.5 flex justify-between text-xs text-zinc-400">
                <span>Healing Confidence Threshold</span>
                <span className="font-mono text-cyan-300">{settings.healing_threshold || '0.42'}</span>
              </label>
              <input
                type="range"
                min={0.15}
                max={0.95}
                step={0.01}
                value={Number(settings.healing_threshold || 0.42)}
                onChange={(e) => updateField('healing_threshold', e.target.value)}
                className="mt-2 w-full accent-indigo-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Clustering Algorithm</label>
              <select
                value={settings.clustering_algo || 'agglomerative'}
                onChange={(e) => updateField('clustering_algo', e.target.value)}
                className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 text-xs text-white"
              >
                <option value="agglomerative">Agglomerative Clustering</option>
                <option value="kmeans">K-Means Clustering</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Default Playwright Workers</label>
              <input
                type="number"
                min={1}
                max={8}
                value={settings.pw_workers || '4'}
                onChange={(e) => updateField('pw_workers', e.target.value)}
                className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 font-mono text-xs text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Movie Booking SUT URL</label>
              <input
                type="text"
                value={settings.sut_url || 'http://127.0.0.1:3100'}
                onChange={(e) => updateField('sut_url', e.target.value)}
                className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 font-mono text-xs text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Python FastAPI ML URL</label>
              <input
                type="text"
                value={settings.ai_service_url || 'http://127.0.0.1:8100'}
                onChange={(e) => updateField('ai_service_url', e.target.value)}
                className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 font-mono text-xs text-white"
              />
            </div>

            <div className="flex items-end pb-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Saving...' : 'Save Configuration'}
              </button>
            </div>
          </div>
        </GlassCard>
      </form>

      {/* Database & SUT Maintenance */}
      <GlassCard className="p-5">
        <div className="mb-3 flex items-center gap-2">
          <Database className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-white">SQLite Database & SUT Maintenance</h2>
        </div>
        <p className="mb-4 text-xs text-zinc-400">
          Restore the Demo Movie Booking SUT seed state or wipe historical test runs to start a clean live demonstration.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleResetSut}
            className="inline-flex items-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
          >
            <RotateCcw className="h-3.5 w-3.5 text-cyan-400" />
            Reset Demo SUT Database
          </button>
          <button
            type="button"
            onClick={handleClearHistory}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Framework Execution History
          </button>
        </div>
      </GlassCard>
    </div>
  );
}
