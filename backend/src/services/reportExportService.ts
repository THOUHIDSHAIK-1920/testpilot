import { getDashboardMetrics } from './analyticsService';
import { listHealingHistory } from './healingService';
import { listRcaReports } from './rcaService';
import { listTestCases } from './testCaseService';
import { listTestRuns } from './testRunnerService';
import { listVisualResults } from './visualService';

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function generateJsonExport() {
  const metrics = await getDashboardMetrics();
  const testCases = listTestCases();
  const runs = listTestRuns();
  const healing = listHealingHistory();
  const rca = listRcaReports();
  const visual = listVisualResults();

  return {
    exportedAt: new Date().toISOString(),
    projectTitle:
      'AI-Powered Intelligent Software Testing Framework for Movie Ticket Booking Applications Using Hybrid AI and Playwright Automation',
    metrics: metrics.kpis,
    testCases,
    runs,
    healing,
    rcaReports: rca,
    visualComparisons: visual,
  };
}

export async function generateCsvExport(): Promise<string> {
  const metrics = await getDashboardMetrics();
  const testCases = listTestCases();
  const rca = listRcaReports();

  const escapeCsv = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines: string[] = [];

  lines.push(['SECTION', 'METRIC_OR_ID', 'NAME_OR_TITLE', 'MODULE_OR_CATEGORY', 'STATUS_OR_VALUE', 'DETAILS'].map(escapeCsv).join(','));
  for (const [key, val] of Object.entries(metrics.kpis)) {
    lines.push(['KPI', key, key, 'Analytics', String(val), 'Calculated from SQLite'].map(escapeCsv).join(','));
  }
  for (const tc of testCases) {
    lines.push(
      ['TEST_CASE', tc.testCode, tc.title, tc.module, tc.status, `${tc.testType} | ${tc.priority} | ${tc.generationSource}`]
        .map(escapeCsv)
        .join(',')
    );
  }
  for (const r of rca) {
    lines.push(
      ['RCA', String(r.failedTestId), String(r.testTitle), String(r.failureCategory), String(r.severity), String(r.probableRootCause)]
        .map(escapeCsv)
        .join(',')
    );
  }

  return lines.join('\n');
}

export async function generateHtmlExport(): Promise<string> {
  const payload = await generateJsonExport();
  const k = payload.metrics;

  const runRows = (payload.runs as Array<Record<string, unknown>>)
    .map(
      (r) => `
      <tr>
        <td><code>${esc(r.run_code)}</code></td>
        <td>${esc(r.suite_mode)}</td>
        <td>${esc(r.environment)}</td>
        <td>${esc(r.status)}</td>
        <td>${esc(r.passed_tests)} / ${esc(r.total_tests)}</td>
        <td>${((Number(r.duration_ms) || 0) / 1000).toFixed(2)}s</td>
      </tr>`
    )
    .join('');

  const rcaRows = (payload.rcaReports as Array<Record<string, unknown>>)
    .map(
      (r) => `
      <tr>
        <td><code>${esc(r.failedTestId)}</code></td>
        <td>${esc(r.module)}</td>
        <td><strong>${esc(r.failureCategory)}</strong></td>
        <td>${esc(r.severity)}</td>
        <td>${esc(r.probableRootCause)}</td>
        <td>${esc(r.suggestedFix)}</td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>CineTest AI — Execution & Intelligence Report</title>
  <style>
    body { font-family: Inter, system-ui, sans-serif; background: #09090b; color: #e4e4e7; margin: 0; padding: 32px; }
    .container { max-width: 1120px; margin: 0 auto; }
    h1 { font-size: 22px; margin-bottom: 4px; color: #fff; }
    .sub { color: #a1a1aa; font-size: 13px; margin-bottom: 24px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; margin-bottom: 28px; }
    .card { background: #18181b; border: 1px solid #27272a; border-radius: 10px; padding: 16px; }
    .label { font-size: 12px; color: #a1a1aa; }
    .val { font-size: 24px; font-weight: 700; color: #38bdf8; margin-top: 6px; }
    h2 { font-size: 16px; margin: 24px 0 12px; color: #f4f4f5; }
    table { width: 100%; border-collapse: collapse; background: #18181b; border-radius: 10px; overflow: hidden; margin-bottom: 24px; }
    th, td { text-align: left; padding: 10px 14px; border-bottom: 1px solid #27272a; font-size: 13px; }
    th { background: #111113; color: #a1a1aa; font-weight: 600; }
    code { color: #a78bfa; }
  </style>
</head>
<body>
  <div class="container">
    <h1>${esc(payload.projectTitle)}</h1>
    <div class="sub">Generated on ${esc(payload.exportedAt)} from persisted SQLite execution records.</div>
    <div class="grid">
      <div class="card"><div class="label">Total Test Cases</div><div class="val">${k.totalTestCases}</div></div>
      <div class="card"><div class="label">Passed / Failed</div><div class="val">${k.passedTests} / ${k.failedTests}</div></div>
      <div class="card"><div class="label">Generation Accuracy</div><div class="val">${k.testCaseGenerationAccuracy}%</div></div>
      <div class="card"><div class="label">Automation Coverage</div><div class="val">${k.testAutomationCoverage}%</div></div>
      <div class="card"><div class="label">Healing Success Rate</div><div class="val">${k.locatorHealingSuccessRate}%</div></div>
      <div class="card"><div class="label">Defects Detected</div><div class="val">${k.defectsDetected}</div></div>
    </div>
    <h2>Execution Runs</h2>
    <table>
      <thead><tr><th>Run</th><th>Suite</th><th>Environment</th><th>Status</th><th>Passed</th><th>Duration</th></tr></thead>
      <tbody>${runRows || '<tr><td colspan="6">No execution runs recorded.</td></tr>'}</tbody>
    </table>
    <h2>Root-Cause Analysis Reports</h2>
    <table>
      <thead><tr><th>Test ID</th><th>Module</th><th>Category</th><th>Severity</th><th>Root Cause</th><th>Suggested Fix</th></tr></thead>
      <tbody>${rcaRows || '<tr><td colspan="6">No root-cause reports recorded.</td></tr>'}</tbody>
    </table>
  </div>
</body>
</html>`;
}
