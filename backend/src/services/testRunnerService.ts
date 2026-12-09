import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { PATHS, PROJECT_ROOT } from '../config';
import { getDb } from '../db/database';
import { addNotification, getSetting } from '../db/init';
import { compileAndValidateSpecs } from './testCaseService';

export interface RunTestsRequest {
  suiteMode: 'all' | 'smoke' | 'regression' | 'manual' | 'generated';
  workers?: number;
  retries?: number;
  locatorChange?: boolean;
  bugInjection?: boolean;
  healingEnabled?: boolean;
  sutUrl?: string;
  environment?: string;
}

interface PlaywrightJsonReport {
  runId: string;
  timestamp: string;
  mode: string;
  locatorChange: boolean;
  bugInjection: boolean;
  totalDurationMs: number;
  summary: {
    total: number;
    passed: number;
    failed: number;
    skipped: number;
    flaky: number;
  };
  tests: Array<{
    id: string;
    title: string;
    file: string;
    suiteType: 'manual' | 'generated';
    module: string;
    tags: string[];
    status: 'passed' | 'failed' | 'timedOut' | 'skipped' | 'interrupted';
    durationMs: number;
    retries: number;
    flaky: boolean;
    error?: string;
    stack?: string;
    screenshotPath?: string;
    tracePath?: string;
    consoleLogs: Array<{ type: string; text: string; timestamp: string }>;
    networkLogs: Array<{ method: string; url: string; status: number; timestamp: string }>;
    domDiff?: string;
    healingEvents: Array<{
      timestamp: string;
      testTitle: string;
      pageName: string;
      logicalName: string;
      oldLocator: string;
      newLocator: string | null;
      score: number;
      threshold?: number;
      success: boolean;
      method?: string;
      clusterId?: number;
      topCandidates?: unknown[];
    }>;
    detectedBugId?: string;
  }>;
}

let activeRunId: number | null = null;

function nextRunCode(): string {
  const db = getDb();
  const row = db.prepare('SELECT COUNT(*) as cnt FROM test_runs').get() as { cnt: number };
  return `RUN-${String((row?.cnt || 0) + 1).padStart(3, '0')}`;
}

export function getActiveRunId(): number | null {
  return activeRunId;
}

export function listTestRuns() {
  const db = getDb();
  return db.prepare('SELECT * FROM test_runs ORDER BY id DESC LIMIT 50').all();
}

export function getTestRunDetails(runId: number) {
  const db = getDb();
  const run = db.prepare('SELECT * FROM test_runs WHERE id = ?').get(runId);
  if (!run) return null;
  const results = db.prepare('SELECT * FROM test_results WHERE run_id = ? ORDER BY id ASC').all();
  const healingEvents = db.prepare('SELECT * FROM healing_events WHERE run_id = ? ORDER BY id ASC').all();
  const failureLogs = db.prepare('SELECT * FROM failure_logs WHERE run_id = ? ORDER BY id ASC').all();
  return {
    run,
    results,
    healingEvents,
    failureLogs,
  };
}

export async function startPlaywrightRun(req: RunTestsRequest) {
  if (activeRunId !== null) {
    throw new Error(`A test execution (run #${activeRunId}) is already in progress.`);
  }

  const db = getDb();
  const sutUrl = req.sutUrl || getSetting('sut_url', 'http://127.0.0.1:3100');
  const aiServiceUrl = getSetting('ai_service_url', 'http://127.0.0.1:8100');
  const threshold = Number(getSetting('healing_threshold', '0.42'));
  const workers = Math.max(1, Math.min(8, Number(req.workers ?? getSetting('pw_workers', '4'))));
  const retries = Math.max(0, Math.min(3, Number(req.retries ?? getSetting('pw_retries', '0'))));
  const locatorChange = Boolean(req.locatorChange);
  const bugInjection = Boolean(req.bugInjection);
  const healingEnabled = req.healingEnabled !== false;
  const environment = req.environment || getSetting('environment_name', 'Local Demo SUT');

  // If running generated suite, ensure current SQLite test cases are compiled
  if (req.suiteMode === 'generated') {
    const tcCount = (db.prepare('SELECT COUNT(*) as cnt FROM test_cases').get() as { cnt: number }).cnt;
    if (tcCount === 0) {
      throw new Error('No generated test cases found. Generate test cases in Module 1 before running the generated suite.');
    }
    compileAndValidateSpecs();
  }

  // Verify SUT is reachable and sync its runtime mode
  try {
    await fetch(`${sutUrl}/api/reset`, { method: 'POST' });
    await fetch(`${sutUrl}/api/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ locatorChange, bugInjection }),
    });
  } catch (err) {
    throw new Error(
      `Cannot reach Demo Movie Booking SUT at ${sutUrl}. Ensure the SUT server is running. (${err instanceof Error ? err.message : String(err)})`
    );
  }

  // Note: clear results.json before run so stale data is never read if Playwright fails early
  if (fs.existsSync(PATHS.resultsJson)) {
    fs.unlinkSync(PATHS.resultsJson);
  }

  const runCode = nextRunCode();
  const now = new Date().toISOString();
  const user = db.prepare('SELECT id FROM users LIMIT 1').get() as { id?: number } | undefined;

  const insertRun = db
    .prepare(
      `INSERT INTO test_runs (
        run_code, environment, suite_mode, workers, retries,
        locator_change, bug_injection, healing_enabled, status,
        started_at, triggered_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'running', ?, ?)`
    )
    .run(
      runCode,
      environment,
      req.suiteMode,
      workers,
      retries,
      locatorChange ? 1 : 0,
      bugInjection ? 1 : 0,
      healingEnabled ? 1 : 0,
      now,
      user?.id ?? null
    );

  const runId = Number(insertRun.lastInsertRowid);
  activeRunId = runId;

  const pwArgs = ['playwright', 'test'];
  if (req.suiteMode === 'smoke') {
    pwArgs.push('--grep', '@smoke');
  } else if (req.suiteMode === 'regression') {
    pwArgs.push('--grep', '@regression');
  } else if (req.suiteMode === 'manual') {
    pwArgs.push('tests/manual');
  } else if (req.suiteMode === 'generated') {
    pwArgs.push('tests/generated');
  }
  pwArgs.push('--workers', String(workers), '--retries', String(retries));

  const env = {
    ...process.env,
    SUT_URL: sutUrl,
    AI_SERVICE_URL: aiServiceUrl,
    LOCATOR_CHANGE: String(locatorChange),
    BUG_INJECTION: String(bugInjection),
    HEALING_ENABLED: String(healingEnabled),
    HEALING_THRESHOLD: String(threshold),
    PW_WORKERS: String(workers),
    PW_RETRIES: String(retries),
    RUN_MODE: `${req.suiteMode}${locatorChange ? '+locator-change' : ''}${bugInjection ? '+bugs' : ''}`,
    FORCE_COLOR: '0',
  };

  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const child = spawn(npxCmd, pwArgs, {
    cwd: PROJECT_ROOT,
    env,
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stdoutBuffer = '';
  const appendLog = (chunk: Buffer) => {
    const text = chunk.toString('utf-8');
    stdoutBuffer = (stdoutBuffer + text).slice(-60_000);
    db.prepare('UPDATE test_runs SET stdout_log = ? WHERE id = ?').run(stdoutBuffer, runId);
  };

  child.stdout.on('data', appendLog);
  child.stderr.on('data', appendLog);

  child.on('close', (exitCode) => {
    try {
      const completedAt = new Date().toISOString();
      const runArtifactsDir = path.join(PATHS.artifactsDir, 'runs', runCode);
      if (!fs.existsSync(runArtifactsDir)) {
        fs.mkdirSync(runArtifactsDir, { recursive: true });
      }

      if (fs.existsSync(PATHS.resultsJson)) {
        const report = JSON.parse(fs.readFileSync(PATHS.resultsJson, 'utf-8')) as PlaywrightJsonReport;
        const insertResult = db.prepare(`
          INSERT INTO test_results (
            run_id, test_case_id, test_code, test_title, file_path, suite_type,
            module, tags_json, status, duration_ms, retries, flaky,
            error_message, stack_trace, screenshot_path, trace_path, detected_bug_id, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        const insertFailureLog = db.prepare(`
          INSERT INTO failure_logs (
            run_id, test_result_id, console_logs_json, network_logs_json,
            dom_diff_json, error_message, stack_trace, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);

        const insertHealing = db.prepare(`
          INSERT INTO healing_events (
            run_id, test_result_id, test_title, page_name, logical_name,
            original_locator, replacement_locator, similarity_score, threshold_used,
            status, method, cluster_id, candidates_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        const updateTc = db.prepare(
          'UPDATE test_cases SET status = ?, actual_result = ?, updated_at = ? WHERE id = ?'
        );

        for (const t of report.tests || []) {
          const codeMatch = t.title.match(/^\[(TC-\d+)\]/);
          const testCode = codeMatch ? codeMatch[1] : '';
          let testCaseId: number | null = null;
          if (testCode) {
            const tcRow = db.prepare('SELECT id FROM test_cases WHERE test_code = ?').get(testCode) as
              | { id?: number }
              | undefined;
            testCaseId = tcRow?.id ?? null;
          }

          let publicScreenshot = '';
          if (t.screenshotPath) {
            const absShot = path.join(PROJECT_ROOT, t.screenshotPath);
            if (fs.existsSync(absShot)) {
              const targetName = `${Date.now()}-${path.basename(absShot)}`;
              fs.copyFileSync(absShot, path.join(runArtifactsDir, targetName));
              publicScreenshot = `/artifacts/runs/${runCode}/${targetName}`;
            }
          }

          const resInsert = insertResult.run(
            runId,
            testCaseId,
            testCode,
            t.title,
            t.file,
            t.suiteType,
            t.module,
            JSON.stringify(t.tags || []),
            t.status,
            t.durationMs,
            t.retries,
            t.flaky ? 1 : 0,
            t.error || '',
            t.stack || '',
            publicScreenshot,
            t.tracePath || '',
            t.detectedBugId || '',
            completedAt
          );
          const testResultId = Number(resInsert.lastInsertRowid);

          if (testCaseId !== null) {
            const mappedStatus =
              t.status === 'passed' ? 'Passed' : t.status === 'skipped' ? 'Skipped' : 'Failed';
            const actualSummary =
              t.status === 'passed'
                ? `Passed in ${(t.durationMs / 1000).toFixed(2)}s (${runCode})`
                : (t.error || 'Execution failed').split('\n')[0].slice(0, 200);
            updateTc.run(mappedStatus, actualSummary, completedAt, testCaseId);
          }

          if (t.status !== 'passed' && t.status !== 'skipped') {
            insertFailureLog.run(
              runId,
              testResultId,
              JSON.stringify(t.consoleLogs || []),
              JSON.stringify(t.networkLogs || []),
              t.domDiff || '',
              t.error || '',
              t.stack || '',
              completedAt
            );
          }

          for (const h of t.healingEvents || []) {
            const healStatus = h.success
              ? 'Healed successfully'
              : h.score > 0
                ? 'Below threshold'
                : 'Failed';
            insertHealing.run(
              runId,
              testResultId,
              h.testTitle || t.title,
              h.pageName,
              h.logicalName,
              h.oldLocator,
              h.newLocator,
              h.score,
              h.threshold ?? threshold,
              healStatus,
              h.method || 'tfidf-cosine+agglomerative',
              h.clusterId ?? -1,
              JSON.stringify(h.topCandidates || []),
              h.timestamp || completedAt
            );
          }
        }

        const finalStatus = report.summary.failed > 0 ? 'failed' : 'completed';
        db.prepare(
          `UPDATE test_runs SET
            status = ?, total_tests = ?, passed_tests = ?, failed_tests = ?,
            skipped_tests = ?, flaky_tests = ?, duration_ms = ?, stdout_log = ?,
            completed_at = ?
           WHERE id = ?`
        ).run(
          finalStatus,
          report.summary.total,
          report.summary.passed,
          report.summary.failed,
          report.summary.skipped,
          report.summary.flaky,
          report.totalDurationMs,
          stdoutBuffer,
          completedAt,
          runId
        );

        addNotification(
          `Test Run ${runCode} ${finalStatus === 'completed' ? 'Passed' : 'Completed with Failures'}`,
          `${report.summary.passed}/${report.summary.total} passed, ${report.summary.failed} failed in ${(report.totalDurationMs / 1000).toFixed(2)}s.`,
          report.summary.failed > 0 ? 'warning' : 'success'
        );
      } else {
        db.prepare(
          `UPDATE test_runs SET status = 'failed', error_message = ?, stdout_log = ?, completed_at = ? WHERE id = ?`
        ).run(
          `Playwright exited with code ${exitCode} without generating results.json.`,
          stdoutBuffer,
          completedAt,
          runId
        );
        addNotification(`Test Run ${runCode} Failed`, `Playwright exited with code ${exitCode}.`, 'error');
      }
    } catch (err) {
      db.prepare(
        `UPDATE test_runs SET status = 'failed', error_message = ?, completed_at = ? WHERE id = ?`
      ).run(err instanceof Error ? err.message : String(err), new Date().toISOString(), runId);
    } finally {
      activeRunId = null;
    }
  });

  return db.prepare('SELECT * FROM test_runs WHERE id = ?').get(runId);
}
