import { Router, Request, Response } from 'express';
import fs from 'fs';
import { PATHS } from '../config';
import { getDb } from '../db/database';
import { addNotification, getSetting, setSetting } from '../db/init';
import { getDashboardMetrics } from '../services/analyticsService';
import { analyzeAndProbeLocator, listHealingHistory } from '../services/healingService';
import { getActiveLlmStatus } from '../services/llmService';
import { analyzeFailures, listRcaReports } from '../services/rcaService';
import { generateCsvExport, generateHtmlExport, generateJsonExport } from '../services/reportExportService';
import {
  compileAndValidateSpecs,
  createManualTestCase,
  deleteTestCase,
  exportTestCasesAsCsv,
  generateAndSaveTestCases,
  listScenarios,
  listTestCases,
  regenerateForScenario,
  updateTestCase,
} from '../services/testCaseService';
import { getActiveRunId, getTestRunDetails, listTestRuns, startPlaywrightRun } from '../services/testRunnerService';
import { listVisualResults, runVisualSeatValidation } from '../services/visualService';

export const apiRouter = Router();

// --- Health & Environment ---
apiRouter.get('/health', async (_req: Request, res: Response) => {
  const sutUrl = getSetting('sut_url', 'http://127.0.0.1:3100');
  const aiUrl = getSetting('ai_service_url', 'http://127.0.0.1:8100');

  let sutOnline = false;
  let sutConfig: Record<string, unknown> = {};
  try {
    const r = await fetch(`${sutUrl}/api/health`);
    if (r.ok) {
      sutOnline = true;
      sutConfig = (await r.json()) as Record<string, unknown>;
    }
  } catch {
    sutOnline = false;
  }

  let aiOnline = false;
  let aiStatus: Record<string, unknown> = {};
  try {
    const r = await fetch(`${aiUrl}/health`);
    if (r.ok) {
      aiOnline = true;
      aiStatus = (await r.json()) as Record<string, unknown>;
    }
  } catch {
    aiOnline = false;
  }

  res.json({
    status: 'ok',
    service: 'CineTest AI Platform Backend',
    activeRunId: getActiveRunId(),
    llm: getActiveLlmStatus(),
    sut: { url: sutUrl, online: sutOnline, ...sutConfig },
    aiService: { url: aiUrl, online: aiOnline, ...aiStatus },
  });
});

// --- Module 1: Test Case Design & Planning ---
apiRouter.get('/scenarios', (_req: Request, res: Response) => {
  res.json({ scenarios: listScenarios() });
});

apiRouter.get('/test-cases', (_req: Request, res: Response) => {
  const cases = listTestCases();
  res.json({ testCases: cases });
});

apiRouter.post('/test-cases/generate', async (req: Request, res: Response) => {
  try {
    const { scenario, appUrl, testingType, priority, variations } = req.body || {};
    if (!scenario || typeof scenario !== 'string' || scenario.trim().length < 8) {
      return res.status(400).json({ error: 'Please provide a plain-English scenario (at least 8 characters).' });
    }
    const count = Math.max(1, Math.min(12, Number(variations || 4)));
    const result = await generateAndSaveTestCases({
      scenario: scenario.trim(),
      appUrl: String(appUrl || getSetting('sut_url', 'http://127.0.0.1:3100')),
      testingType: String(testingType || 'all'),
      priority: String(priority || 'High'),
      variations: count,
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate test cases.' });
  }
});

apiRouter.post('/test-cases', (req: Request, res: Response) => {
  try {
    const { title, module, testType, priority, preconditions, steps, expectedResult, tags, testData, templateAction } =
      req.body || {};
    if (!title || !expectedResult) {
      return res.status(400).json({ error: 'Title and expectedResult are required.' });
    }
    const created = createManualTestCase({
      title: String(title),
      module: module || 'Confirmation',
      testType: testType || 'Positive',
      priority: priority || 'High',
      preconditions: String(preconditions || 'CineBook Pro SUT is running.'),
      steps: Array.isArray(steps) ? steps.map(String) : [String(steps || 'Run booking step')],
      expectedResult: String(expectedResult),
      tags: Array.isArray(tags) ? tags.map(String) : ['@regression'],
      testData: testData && typeof testData === 'object' ? testData : {},
      templateAction: templateAction || 'booking_e2e_confirmation',
    });
    res.status(201).json({ testCase: created });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid test case payload.' });
  }
});

apiRouter.put('/test-cases/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid test case ID.' });
  const updated = updateTestCase(id, req.body || {});
  if (!updated) return res.status(404).json({ error: 'Test case not found.' });
  res.json({ testCase: updated });
});

apiRouter.delete('/test-cases/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid test case ID.' });
  const ok = deleteTestCase(id);
  if (!ok) return res.status(404).json({ error: 'Test case not found.' });
  res.json({ deleted: true, id });
});

apiRouter.post('/test-cases/regenerate', async (req: Request, res: Response) => {
  try {
    const scenarioId = Number(req.body?.scenarioId);
    if (!Number.isFinite(scenarioId)) {
      return res.status(400).json({ error: 'Valid scenarioId is required.' });
    }
    const result = await regenerateForScenario(scenarioId);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Regeneration failed.' });
  }
});

apiRouter.post('/test-cases/compile', (_req: Request, res: Response) => {
  try {
    const validation = compileAndValidateSpecs();
    res.json(validation);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Spec compilation failed.' });
  }
});

apiRouter.get('/test-cases/export/json', (_req: Request, res: Response) => {
  const cases = listTestCases();
  res.setHeader('Content-Disposition', 'attachment; filename="cinetest-testcases.json"');
  res.json({ exportedAt: new Date().toISOString(), count: cases.length, testCases: cases });
});

apiRouter.get('/test-cases/export/csv', (_req: Request, res: Response) => {
  const csv = exportTestCasesAsCsv();
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="cinetest-testcases.csv"');
  res.send(csv);
});

// --- Module 2: Playwright Test Execution ---
apiRouter.post('/tests/run', async (req: Request, res: Response) => {
  try {
    const { suiteMode, workers, retries, locatorChange, bugInjection, healingEnabled, sutUrl, environment } =
      req.body || {};
    const validModes = ['all', 'smoke', 'regression', 'manual', 'generated'];
    const mode = validModes.includes(suiteMode) ? suiteMode : 'all';

    const run = await startPlaywrightRun({
      suiteMode: mode,
      workers,
      retries,
      locatorChange,
      bugInjection,
      healingEnabled,
      sutUrl,
      environment,
    });
    res.status(202).json({ run });
  } catch (err) {
    res.status(409).json({ error: err instanceof Error ? err.message : 'Unable to start test run.' });
  }
});

apiRouter.get('/tests/runs', (_req: Request, res: Response) => {
  res.json({ activeRunId: getActiveRunId(), runs: listTestRuns() });
});

apiRouter.get('/tests/runs/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid run ID.' });
  const details = getTestRunDetails(id);
  if (!details) return res.status(404).json({ error: 'Test run not found.' });
  res.json(details);
});

// --- Self-Healing Locators ---
apiRouter.get('/healing/history', (_req: Request, res: Response) => {
  res.json(listHealingHistory());
});

apiRouter.post('/healing/analyze', async (req: Request, res: Response) => {
  try {
    const { pageName, logicalName, originalLocator, threshold, clustering, sutUrl, snapshot, candidates } =
      req.body || {};
    if (!originalLocator || typeof originalLocator !== 'string') {
      return res.status(400).json({ error: 'originalLocator is required.' });
    }
    const result = await analyzeAndProbeLocator({
      pageName: String(pageName || 'Payment'),
      logicalName,
      originalLocator: originalLocator.trim(),
      threshold: threshold !== undefined ? Number(threshold) : undefined,
      clustering,
      sutUrl,
      snapshot,
      candidates,
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Self-healing analysis failed.' });
  }
});

// --- Visual Seat Map Validation ---
apiRouter.get('/visual/results', (_req: Request, res: Response) => {
  res.json({ results: listVisualResults() });
});

apiRouter.post('/visual/validate', async (req: Request, res: Response) => {
  try {
    const { showtimeId, seatsToSelect, bugInjection, updateBaseline, scenarioName } = req.body || {};
    const result = await runVisualSeatValidation({
      showtimeId,
      seatsToSelect,
      bugInjection,
      updateBaseline,
      scenarioName,
    });
    res.json({ result });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Visual validation failed.' });
  }
});

// --- Module 3: Root-Cause Analysis ---
apiRouter.get('/rca/reports', (_req: Request, res: Response) => {
  res.json({ reports: listRcaReports() });
});

apiRouter.post('/rca/analyze', async (req: Request, res: Response) => {
  try {
    const runId = req.body?.runId ? Number(req.body.runId) : undefined;
    const testResultId = req.body?.testResultId ? Number(req.body.testResultId) : undefined;
    const result = await analyzeFailures({ runId, testResultId });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'RCA analysis failed.' });
  }
});

// --- Dashboard & Reports ---
apiRouter.get('/dashboard/metrics', async (_req: Request, res: Response) => {
  try {
    const metrics = await getDashboardMetrics();
    res.json(metrics);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to compute metrics.' });
  }
});

apiRouter.get('/reports/export/json', async (_req: Request, res: Response) => {
  const payload = await generateJsonExport();
  res.setHeader('Content-Disposition', 'attachment; filename="cinetest-intelligence-report.json"');
  res.json(payload);
});

apiRouter.get('/reports/export/csv', async (_req: Request, res: Response) => {
  const csv = await generateCsvExport();
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="cinetest-intelligence-report.csv"');
  res.send(csv);
});

apiRouter.get('/reports/export/html', async (_req: Request, res: Response) => {
  const html = await generateHtmlExport();
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="cinetest-intelligence-report.html"');
  res.send(html);
});

// --- Settings & Notifications & SUT Controls ---
apiRouter.get('/settings', (_req: Request, res: Response) => {
  const db = getDb();
  const rows = db.prepare('SELECT key, value, updated_at FROM settings').all() as Array<{
    key: string;
    value: string;
    updated_at: string;
  }>;
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value;
  const user = db.prepare('SELECT id, email, name, role, avatar_initials FROM users LIMIT 1').get();

  res.json({
    settings: map,
    llmStatus: getActiveLlmStatus(),
    user,
  });
});

apiRouter.put('/settings', (req: Request, res: Response) => {
  const { settings, geminiApiKey, openaiApiKey } = req.body || {};
  const allowedKeys = new Set([
    'llm_provider',
    'gemini_model',
    'openai_model',
    'healing_threshold',
    'healing_enabled',
    'clustering_algo',
    'pw_workers',
    'pw_retries',
    'sut_url',
    'ai_service_url',
    'environment_name',
  ]);

  if (settings && typeof settings === 'object') {
    for (const [k, v] of Object.entries(settings)) {
      if (allowedKeys.has(k)) {
        setSetting(k, String(v));
      }
    }
  }

  // Runtime server-only API key update (never written to SQLite or returned to client)
  if (typeof geminiApiKey === 'string' && geminiApiKey.trim()) {
    process.env.GEMINI_API_KEY = geminiApiKey.trim();
  }
  if (typeof openaiApiKey === 'string' && openaiApiKey.trim()) {
    process.env.OPENAI_API_KEY = openaiApiKey.trim();
  }

  addNotification('Configuration Updated', 'Framework settings saved successfully.', 'info');
  res.json({ saved: true, llmStatus: getActiveLlmStatus() });
});

apiRouter.post('/settings/reset-history', (_req: Request, res: Response) => {
  const db = getDb();
  db.exec(`
    DELETE FROM root_cause_reports;
    DELETE FROM failure_logs;
    DELETE FROM healing_events;
    DELETE FROM test_results;
    DELETE FROM test_runs;
    DELETE FROM visual_comparisons;
    DELETE FROM test_cases;
    DELETE FROM test_scenarios;
    DELETE FROM notifications;
  `);
  if (fs.existsSync(PATHS.domSnapshotsJson)) {
    fs.unlinkSync(PATHS.domSnapshotsJson);
  }
  res.json({ reset: true });
});

apiRouter.get('/notifications', (_req: Request, res: Response) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM notifications ORDER BY id DESC LIMIT 30').all();
  res.json({ notifications: rows });
});

apiRouter.post('/notifications/read-all', (_req: Request, res: Response) => {
  const db = getDb();
  db.prepare('UPDATE notifications SET read = 1').run();
  res.json({ ok: true });
});

apiRouter.post('/sut/config', async (req: Request, res: Response) => {
  const sutUrl = getSetting('sut_url', 'http://127.0.0.1:3100');
  try {
    const r = await fetch(`${sutUrl}/api/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body || {}),
    });
    const data = await r.json();
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: `SUT unreachable at ${sutUrl}: ${err instanceof Error ? err.message : String(err)}` });
  }
});

apiRouter.post('/sut/reset', async (_req: Request, res: Response) => {
  const sutUrl = getSetting('sut_url', 'http://127.0.0.1:3100');
  try {
    const r = await fetch(`${sutUrl}/api/reset`, { method: 'POST' });
    const data = await r.json();
    addNotification('Demo SUT Reset', 'CineBook Pro SQLite database restored to baseline seed.', 'info');
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: `SUT unreachable at ${sutUrl}: ${err instanceof Error ? err.message : String(err)}` });
  }
});
