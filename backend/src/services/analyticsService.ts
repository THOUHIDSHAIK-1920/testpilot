import { getDb } from '../db/database';
import { getSetting } from '../db/init';

const ALL_MODULES = [
  'Login',
  'MovieList',
  'MovieDetails',
  'Showtime',
  'SeatMap',
  'Payment',
  'Confirmation',
] as const;

const RCA_CATEGORIES = [
  'Locator change',
  'Application bug',
  'Data issue',
  'Timing issue',
  'Environment issue',
] as const;

export async function getDashboardMetrics() {
  const db = getDb();

  const testCaseRows = db.prepare('SELECT id, module, status, tsc_valid, dry_run_valid FROM test_cases').all() as Array<{
    id: number;
    module: string;
    status: string;
    tsc_valid: number | null;
    dry_run_valid: number | null;
  }>;

  const runRows = db.prepare('SELECT * FROM test_runs ORDER BY id ASC').all() as Array<{
    id: number;
    run_code: string;
    environment: string;
    suite_mode: string;
    locator_change: number;
    bug_injection: number;
    status: string;
    total_tests: number;
    passed_tests: number;
    failed_tests: number;
    skipped_tests: number;
    duration_ms: number;
    started_at: string;
    completed_at: string | null;
  }>;

  const resultRows = db.prepare('SELECT * FROM test_results ORDER BY id DESC').all() as Array<{
    id: number;
    run_id: number;
    test_code: string;
    test_title: string;
    module: string;
    status: string;
    duration_ms: number;
    error_message: string;
    detected_bug_id: string;
    created_at: string;
  }>;

  const healingRows = db.prepare('SELECT * FROM healing_events ORDER BY id ASC').all() as Array<{
    id: number;
    run_id: number | null;
    page_name: string;
    original_locator: string;
    replacement_locator: string | null;
    similarity_score: number;
    status: string;
    created_at: string;
  }>;

  const rcaRows = db.prepare('SELECT * FROM root_cause_reports ORDER BY id DESC').all() as Array<{
    id: number;
    failed_test_id: string;
    test_title: string;
    module: string;
    failure_category: string;
    severity: string;
    probable_root_cause: string;
    suggested_fix: string;
    linked_bug_id: string;
    analysis_source: string;
    created_at: string;
  }>;

  const visualRows = db.prepare('SELECT * FROM visual_comparisons ORDER BY id DESC LIMIT 10').all() as Array<{
    id: number;
    showtime_id: string;
    scenario_name: string;
    status: string;
    diff_percentage: number;
    created_at: string;
  }>;

  const completedRuns = runRows.filter((r) => r.status !== 'running' && r.status !== 'queued');
  const latestRun = completedRuns.length > 0 ? completedRuns[completedRuns.length - 1] : null;

  // Test case generation accuracy: valid compiled & dry-run tests / total test cases
  const validatedCases = testCaseRows.filter((c) => c.tsc_valid !== null && c.dry_run_valid !== null);
  const validRunnableCases = testCaseRows.filter((c) => c.tsc_valid === 1 && c.dry_run_valid === 1);
  const generationAccuracy =
    validatedCases.length > 0
      ? Number(((validRunnableCases.length / testCaseRows.length) * 100).toFixed(2))
      : 0;

  // Execution totals across runs and latest run
  const totalExecuted = resultRows.length;
  const passedTests = resultRows.filter((r) => r.status === 'passed').length;
  const failedTests = resultRows.filter((r) => r.status !== 'passed' && r.status !== 'skipped').length;
  const skippedTests = resultRows.filter((r) => r.status === 'skipped').length;
  const totalExecutionDurationMs = completedRuns.reduce((sum, r) => sum + (r.duration_ms || 0), 0);

  // Automation coverage across the 7 CineBook Pro modules based on real test cases or executed results
  const coveredModules = new Set<string>();
  for (const tc of testCaseRows) coveredModules.add(tc.module);
  for (const res of resultRows) coveredModules.add(res.module);
  const testAutomationCoverage =
    testCaseRows.length > 0 || resultRows.length > 0
      ? Number(((coveredModules.size / ALL_MODULES.length) * 100).toFixed(2))
      : 0;

  // Healing metrics
  const healingAttempts = healingRows.length;
  const healingSuccesses = healingRows.filter((h) => h.status === 'Healed successfully').length;
  const locatorHealingSuccessRate =
    healingAttempts > 0 ? Number(((healingSuccesses / healingAttempts) * 100).toFixed(2)) : 0;

  // Defects detected (distinct bug IDs + distinct failed test titles if no bug ID)
  const detectedBugs = new Set<string>();
  for (const r of resultRows) {
    if (r.status !== 'passed' && r.status !== 'skipped') {
      detectedBugs.add(r.detected_bug_id || `FAIL:${r.test_title}`);
    }
  }
  for (const rca of rcaRows) {
    if (rca.linked_bug_id) detectedBugs.add(rca.linked_bug_id);
  }
  const defectsDetected = detectedBugs.size;

  // Booking workflow validation rate (pass rate of Confirmation/SeatMap/Payment/E2E tests in latest run or overall)
  const workflowModules = new Set(['SeatMap', 'Payment', 'Confirmation']);
  const workflowResults = resultRows.filter((r) => workflowModules.has(r.module));
  const workflowPassed = workflowResults.filter((r) => r.status === 'passed').length;
  const bookingWorkflowValidationRate =
    workflowResults.length > 0 ? Number(((workflowPassed / workflowResults.length) * 100).toFixed(2)) : 0;

  // Charts
  const passVsFail = [
    { name: 'Passed', value: passedTests, color: '#10b981' },
    { name: 'Failed', value: failedTests, color: '#f43f5e' },
    { name: 'Skipped', value: skippedTests, color: '#64748b' },
  ];

  const executionHistory = completedRuns.map((r) => {
    const passRate = r.total_tests > 0 ? Number(((r.passed_tests / r.total_tests) * 100).toFixed(1)) : 0;
    return {
      runCode: r.run_code,
      mode: r.locator_change && r.bug_injection ? 'Locator+Bugs' : r.locator_change ? 'Locator-Change' : r.bug_injection ? 'Bug-Injection' : 'Normal',
      passed: r.passed_tests,
      failed: r.failed_tests,
      skipped: r.skipped_tests,
      total: r.total_tests,
      passRate,
      durationSec: Number(((r.duration_ms || 0) / 1000).toFixed(2)),
    };
  });

  const moduleCoverage = ALL_MODULES.map((mod) => {
    const modCases = testCaseRows.filter((c) => c.module === mod).length;
    const modResults = resultRows.filter((r) => r.module === mod);
    const modPassed = modResults.filter((r) => r.status === 'passed').length;
    const modFailed = modResults.filter((r) => r.status !== 'passed' && r.status !== 'skipped').length;
    const coveragePct =
      modCases > 0 || modResults.length > 0
        ? modResults.length > 0
          ? Number(((modPassed / modResults.length) * 100).toFixed(1))
          : 100
        : 0;
    return {
      module: mod,
      testCases: modCases,
      executed: modResults.length,
      passed: modPassed,
      failed: modFailed,
      coveragePct,
    };
  });

  const failureDistribution = RCA_CATEGORIES.map((cat) => ({
    category: cat,
    count: rcaRows.filter((r) => r.failure_category === cat).length,
  }));

  // Group healing events by batch/run or window of 10
  const healingHistoryMap = new Map<string, { label: string; attempts: number; healed: number; scoreSum: number }>();
  for (const h of healingRows) {
    const key = h.run_id ? `Run #${h.run_id}` : 'Live Probes';
    const curr = healingHistoryMap.get(key) || { label: key, attempts: 0, healed: 0, scoreSum: 0 };
    curr.attempts += 1;
    if (h.status === 'Healed successfully') curr.healed += 1;
    curr.scoreSum += h.similarity_score || 0;
    healingHistoryMap.set(key, curr);
  }
  const healingHistory = Array.from(healingHistoryMap.values()).map((g) => ({
    label: g.label,
    attempts: g.attempts,
    healed: g.healed,
    avgScore: g.attempts > 0 ? Number((g.scoreSum / g.attempts).toFixed(2)) : 0,
    successRate: g.attempts > 0 ? Number(((g.healed / g.attempts) * 100).toFixed(1)) : 0,
  }));

  const executionTimeComparison = completedRuns.map((r) => ({
    runCode: r.run_code,
    automatedSec: Number(((r.duration_ms || 0) / 1000).toFixed(2)),
    manualEstimateSec: (r.total_tests || 0) * 45,
  }));

  // Optional ML bug risk prediction from FastAPI /predict when runs exist
  let moduleRiskPredictions: Array<Record<string, unknown>> = [];
  if (completedRuns.length > 0) {
    try {
      const aiUrl = getSetting('ai_service_url', 'http://127.0.0.1:8100');
      const records = ALL_MODULES.map((mod) => {
        const modRes = resultRows.filter((r) => r.module === mod);
        const failCount = modRes.filter((r) => r.status !== 'passed' && r.status !== 'skipped').length;
        const healCount = healingRows.filter((h) => h.page_name === mod).length;
        const flakiness = modRes.length > 0 ? Number((Math.min(1, healCount / Math.max(1, modRes.length * 4))).toFixed(3)) : 0;
        return {
          module: mod,
          failure_count: failCount,
          healing_count: healCount,
          flakiness,
          has_bug: failCount > 0 ? 1 : 0,
        };
      });
      const resp = await fetch(`${aiUrl}/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ records }),
      });
      if (resp.ok) {
        const predData = (await resp.json()) as { predictions?: Array<Record<string, unknown>> };
        moduleRiskPredictions = predData.predictions || [];
      }
    } catch {
      // FastAPI unavailable — leave empty instead of fabricating
    }
  }

  return {
    hasData: testCaseRows.length > 0 || completedRuns.length > 0 || healingRows.length > 0 || visualRows.length > 0,
    hasExecutions: completedRuns.length > 0,
    kpis: {
      totalTestCases: testCaseRows.length,
      totalRuns: completedRuns.length,
      totalExecutedTests: totalExecuted,
      passedTests,
      failedTests,
      skippedTests,
      testAutomationCoverage,
      testCaseGenerationAccuracy: generationAccuracy,
      locatorHealingSuccessRate,
      healingAttempts,
      healingSuccesses,
      defectsDetected,
      totalExecutionDurationMs,
      bookingWorkflowValidationRate,
      visualChecksCount: visualRows.length,
    },
    latestRun,
    charts: {
      passVsFail,
      executionHistory,
      moduleCoverage,
      failureDistribution,
      healingHistory,
      executionTimeComparison,
    },
    recentRuns: completedRuns.slice(-8).reverse(),
    recentFailures: resultRows
      .filter((r) => r.status !== 'passed' && r.status !== 'skipped')
      .slice(0, 8),
    recentHealingEvents: [...healingRows].reverse().slice(0, 8),
    recentRcaSummaries: rcaRows.slice(0, 8),
    recentVisualChecks: visualRows.slice(0, 6),
    moduleRiskPredictions,
  };
}
