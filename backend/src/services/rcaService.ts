import { getDb } from '../db/database';
import { addNotification } from '../db/init';
import { analyzeFailureWithAi } from './llmService';

export function listRcaReports() {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM root_cause_reports ORDER BY id DESC LIMIT 200')
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: r.id,
    runId: r.run_id,
    testResultId: r.test_result_id,
    failedTestId: r.failed_test_id,
    testTitle: r.test_title,
    module: r.module,
    failureCategory: r.failure_category,
    errorDescription: r.error_description,
    probableRootCause: r.probable_root_cause,
    suggestedFix: r.suggested_fix,
    severity: r.severity,
    confidence: r.confidence,
    linkedBugId: r.linked_bug_id,
    relatedLog: JSON.parse(String(r.related_log_json || '{}')),
    analysisSource: r.analysis_source,
    createdAt: r.created_at,
  }));
}

export async function analyzeFailures(params: { runId?: number; testResultId?: number }) {
  const db = getDb();

  let targetRunId = params.runId;
  if (!targetRunId && !params.testResultId) {
    const latestWithFailures = db
      .prepare("SELECT id FROM test_runs WHERE failed_tests > 0 ORDER BY id DESC LIMIT 1")
      .get() as { id?: number } | undefined;
    targetRunId = latestWithFailures?.id;
  }

  if (!targetRunId && !params.testResultId) {
    return {
      analyzedCount: 0,
      source: 'None',
      reports: [],
      message: 'No failed test executions found in database to analyze.',
    };
  }

  const failedRows = (
    params.testResultId
      ? db.prepare("SELECT * FROM test_results WHERE id = ? AND status NOT IN ('passed', 'skipped')").all(params.testResultId)
      : db
          .prepare("SELECT * FROM test_results WHERE run_id = ? AND status NOT IN ('passed', 'skipped') ORDER BY id ASC")
          .all(targetRunId!)
  ) as Array<{
    id: number;
    run_id: number;
    test_code: string;
    test_title: string;
    file_path: string;
    module: string;
    error_message: string;
    stack_trace: string;
    detected_bug_id: string;
    screenshot_path: string;
  }>;

  if (failedRows.length === 0) {
    return {
      analyzedCount: 0,
      source: 'None',
      reports: [],
      message: 'Selected test run has 0 failures.',
    };
  }

  // Clear stale RCA reports for the targeted scope before inserting fresh analysis
  if (params.testResultId) {
    db.prepare('DELETE FROM root_cause_reports WHERE test_result_id = ?').run(params.testResultId);
  } else if (targetRunId) {
    db.prepare('DELETE FROM root_cause_reports WHERE run_id = ?').run(targetRunId);
  }

  const insertRca = db.prepare(`
    INSERT INTO root_cause_reports (
      run_id, test_result_id, failed_test_id, test_title, module,
      failure_category, error_description, probable_root_cause, suggested_fix,
      severity, confidence, linked_bug_id, related_log_json, analysis_source, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const createdIds: number[] = [];
  let lastSource = 'Deterministic Fallback';
  const now = new Date().toISOString();

  for (const row of failedRows) {
    const logRow = db
      .prepare('SELECT * FROM failure_logs WHERE test_result_id = ? ORDER BY id DESC LIMIT 1')
      .get(row.id) as
      | {
          console_logs_json?: string;
          network_logs_json?: string;
          dom_diff_json?: string;
        }
      | undefined;

    const consoleLogs = JSON.parse(logRow?.console_logs_json || '[]') as Array<{ type: string; text: string }>;
    const networkLogs = JSON.parse(logRow?.network_logs_json || '[]') as Array<{
      method: string;
      url: string;
      status: number;
    }>;
    const domDiff = logRow?.dom_diff_json || '';
    const failedTestId = row.test_code || `TR-${row.id}`;

    const analysis = await analyzeFailureWithAi({
      failedTestId,
      testTitle: row.test_title,
      module: row.module,
      errorMessage: row.error_message || 'Test assertion failed',
      stackTrace: row.stack_trace || '',
      consoleLogs,
      networkLogs,
      domDiff,
    });

    lastSource = analysis.analysisSource;
    const relatedLog = {
      filePath: row.file_path,
      error: row.error_message,
      stack: row.stack_trace,
      consoleLogs,
      networkLogs,
      domDiff,
      screenshotUrl: row.screenshot_path,
    };

    const res = insertRca.run(
      row.run_id,
      row.id,
      failedTestId,
      row.test_title,
      row.module,
      analysis.category,
      analysis.errorDescription,
      analysis.probableRootCause,
      analysis.suggestedFix,
      analysis.severity,
      analysis.confidence,
      analysis.linkedBugId || row.detected_bug_id || '',
      JSON.stringify(relatedLog),
      analysis.analysisSource,
      now
    );

    createdIds.push(Number(res.lastInsertRowid));
  }

  addNotification(
    'Root-Cause Analysis Complete',
    `Analyzed ${createdIds.length} failure(s) using ${lastSource}.`,
    'info'
  );

  const allReports = listRcaReports();
  const newlyCreated = allReports.filter((r) => createdIds.includes(Number(r.id)));

  return {
    analyzedCount: newlyCreated.length,
    source: lastSource,
    reports: newlyCreated,
  };
}
