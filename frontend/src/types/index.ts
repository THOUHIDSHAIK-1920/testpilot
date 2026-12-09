export type NavTab =
  | 'overview'
  | 'generator'
  | 'execution'
  | 'healing'
  | 'visual'
  | 'rca'
  | 'analytics'
  | 'settings';

export interface LlmStatus {
  configuredProvider: 'fallback' | 'gemini' | 'openai';
  effectiveProvider: 'fallback' | 'gemini' | 'openai';
  sourceLabel: string;
  hasGeminiKey: boolean;
  hasOpenAiKey: boolean;
  geminiModel: string;
  openaiModel: string;
}

export interface HealthResponse {
  status: string;
  service: string;
  activeRunId: number | null;
  llm: LlmStatus;
  sut: {
    url: string;
    online: boolean;
    locatorChange?: boolean;
    bugInjection?: boolean;
  };
  aiService: {
    url: string;
    online: boolean;
    modelAccuracy?: number;
    trainingSamples?: number;
  };
}

export interface TestCaseItem {
  id: number;
  testCode: string;
  scenarioId: number | null;
  title: string;
  module: string;
  testType: 'Positive' | 'Negative' | 'Boundary';
  priority: 'High' | 'Medium' | 'Low';
  preconditions: string;
  steps: string[];
  testData: Record<string, unknown>;
  expectedResult: string;
  actualResult: string;
  status: string;
  generationSource: string;
  tags: string[];
  templateAction: string;
  specFile: string;
  tscValid: boolean | null;
  dryRunValid: boolean | null;
  createdAt: string;
  updatedAt: string;
}

export interface CompiledSpecInfo {
  module: string;
  fileName: string;
  relPath: string;
  testCaseCodes: string[];
  tscValid: boolean;
  dryRunValid: boolean;
  error?: string;
  code: string;
}

export interface CompileValidationResponse {
  totalTests: number;
  validTests: number;
  generationAccuracy: number;
  specs: CompiledSpecInfo[];
}

export interface TestRunItem {
  id: number;
  run_code: string;
  environment: string;
  suite_mode: string;
  workers: number;
  retries: number;
  locator_change: number;
  bug_injection: number;
  healing_enabled: number;
  status: 'queued' | 'running' | 'completed' | 'failed';
  total_tests: number;
  passed_tests: number;
  failed_tests: number;
  skipped_tests: number;
  flaky_tests: number;
  duration_ms: number;
  stdout_log: string;
  error_message: string;
  started_at: string;
  completed_at: string | null;
}

export interface TestResultItem {
  id: number;
  run_id: number;
  test_case_id: number | null;
  test_code: string;
  test_title: string;
  file_path: string;
  suite_type: string;
  module: string;
  tags_json: string;
  status: string;
  duration_ms: number;
  retries: number;
  flaky: number;
  error_message: string;
  stack_trace: string;
  screenshot_path: string;
  trace_path: string;
  detected_bug_id: string;
  created_at: string;
}

export interface HealingCandidate {
  selector: string | null;
  score: number;
  tfidfScore: number;
  semanticScore: number;
  pathScore: number;
  clusterId: number;
  sameCluster: boolean;
  tag: string;
  id?: string;
  classes?: string[];
  text: string;
  attributes?: Record<string, string>;
  parentPath?: string;
  siblings?: string[];
}

export interface HealingEventItem {
  id: number;
  runId: number | null;
  testResultId: number | null;
  testTitle: string;
  pageName: string;
  logicalName: string;
  originalLocator: string;
  replacementLocator: string | null;
  similarityScore: number;
  thresholdUsed: number;
  status: string;
  method: string;
  clusterId: number;
  candidates: HealingCandidate[];
  createdAt: string;
}

export interface VisualAssertion {
  name: string;
  expected: string;
  actual: string;
  passed: boolean;
}

export interface VisualComparisonItem {
  id: number;
  showtimeId: string;
  scenarioName: string;
  status: string;
  diffPercentage: number;
  mismatchedPixels: number;
  totalPixels: number;
  baselineScreenshotUrl: string;
  currentScreenshotUrl: string;
  diffScreenshotUrl: string;
  availableCount: number;
  selectedCount: number;
  bookedCount: number;
  expectedTotalPrice: string;
  actualTotalPrice: string;
  bookedSelectableBlocked: boolean;
  domAssertions: VisualAssertion[];
  createdAt: string;
}

export interface RcaReportItem {
  id: number;
  runId: number | null;
  testResultId: number | null;
  failedTestId: string;
  testTitle: string;
  module: string;
  failureCategory:
    | 'Locator change'
    | 'Application bug'
    | 'Data issue'
    | 'Timing issue'
    | 'Environment issue';
  errorDescription: string;
  probableRootCause: string;
  suggestedFix: string;
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  confidence: number;
  linkedBugId: string;
  relatedLog: {
    filePath?: string;
    error?: string;
    stack?: string;
    consoleLogs?: Array<{ type: string; text: string }>;
    networkLogs?: Array<{ method: string; url: string; status: number }>;
    domDiff?: string;
    screenshotUrl?: string;
  };
  analysisSource: string;
  createdAt: string;
}

export interface DashboardMetrics {
  hasData: boolean;
  hasExecutions: boolean;
  kpis: {
    totalTestCases: number;
    totalRuns: number;
    totalExecutedTests: number;
    passedTests: number;
    failedTests: number;
    skippedTests: number;
    testAutomationCoverage: number;
    testCaseGenerationAccuracy: number;
    locatorHealingSuccessRate: number;
    healingAttempts: number;
    healingSuccesses: number;
    defectsDetected: number;
    totalExecutionDurationMs: number;
    bookingWorkflowValidationRate: number;
    visualChecksCount: number;
  };
  latestRun: TestRunItem | null;
  charts: {
    passVsFail: Array<{ name: string; value: number; color: string }>;
    executionHistory: Array<{
      runCode: string;
      mode: string;
      passed: number;
      failed: number;
      skipped: number;
      total: number;
      passRate: number;
      durationSec: number;
    }>;
    moduleCoverage: Array<{
      module: string;
      testCases: number;
      executed: number;
      passed: number;
      failed: number;
      coveragePct: number;
    }>;
    failureDistribution: Array<{ category: string; count: number }>;
    healingHistory: Array<{
      label: string;
      attempts: number;
      healed: number;
      avgScore: number;
      successRate: number;
    }>;
    executionTimeComparison: Array<{
      runCode: string;
      automatedSec: number;
      manualEstimateSec: number;
    }>;
  };
  recentRuns: TestRunItem[];
  recentFailures: TestResultItem[];
  recentHealingEvents: Array<{
    id: number;
    page_name: string;
    original_locator: string;
    replacement_locator: string | null;
    similarity_score: number;
    status: string;
    created_at: string;
  }>;
  recentRcaSummaries: Array<{
    id: number;
    failed_test_id: string;
    test_title: string;
    failure_category: string;
    severity: string;
    probable_root_cause: string;
    analysis_source: string;
  }>;
  recentVisualChecks: Array<{
    id: number;
    showtime_id: string;
    scenario_name: string;
    status: string;
    diff_percentage: number;
    created_at: string;
  }>;
  moduleRiskPredictions: Array<{
    module: string;
    bugProbability: number;
    riskLevel: string;
    predictedBugProne: boolean;
  }>;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  read: number;
  created_at: string;
}
