import type {
  CompileValidationResponse,
  DashboardMetrics,
  HealingCandidate,
  HealingEventItem,
  HealthResponse,
  LlmStatus,
  NotificationItem,
  RcaReportItem,
  TestCaseItem,
  TestResultItem,
  TestRunItem,
  VisualComparisonItem,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export function artifactUrl(path: string): string {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${API_BASE}${path}`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(apiUrl(path), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getHealth: () => request<HealthResponse>('/api/health'),
  getMetrics: () => request<DashboardMetrics>('/api/dashboard/metrics'),

  // Test Cases
  listTestCases: () => request<{ testCases: TestCaseItem[] }>('/api/test-cases'),
  listScenarios: () =>
    request<{
      scenarios: Array<{
        id: number;
        title: string;
        plain_english: string;
        app_url: string;
        testing_type: string;
        priority: string;
        variations: number;
        created_at: string;
      }>;
    }>('/api/scenarios'),
  generateTestCases: (body: {
    scenario: string;
    appUrl: string;
    testingType: string;
    priority: string;
    variations: number;
  }) =>
    request<{
      scenarioId: number;
      source: string;
      usedFallback: boolean;
      fallbackReason?: string;
      testCases: TestCaseItem[];
    }>('/api/test-cases/generate', { method: 'POST', body: JSON.stringify(body) }),
  createTestCase: (body: Record<string, unknown>) =>
    request<{ testCase: TestCaseItem }>('/api/test-cases', { method: 'POST', body: JSON.stringify(body) }),
  updateTestCase: (id: number, body: Record<string, unknown>) =>
    request<{ testCase: TestCaseItem }>(`/api/test-cases/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteTestCase: (id: number) =>
    request<{ deleted: boolean; id: number }>(`/api/test-cases/${id}`, { method: 'DELETE' }),
  regenerateScenario: (scenarioId: number) =>
    request<{
      scenarioId: number;
      source: string;
      usedFallback: boolean;
      fallbackReason?: string;
      testCases: TestCaseItem[];
    }>('/api/test-cases/regenerate', { method: 'POST', body: JSON.stringify({ scenarioId }) }),
  compileSpecs: () => request<CompileValidationResponse>('/api/test-cases/compile', { method: 'POST' }),

  // Execution
  runTests: (body: {
    suiteMode: 'all' | 'smoke' | 'regression' | 'manual' | 'generated';
    workers: number;
    retries: number;
    locatorChange: boolean;
    bugInjection: boolean;
    healingEnabled: boolean;
    sutUrl?: string;
    environment?: string;
  }) => request<{ run: TestRunItem }>('/api/tests/run', { method: 'POST', body: JSON.stringify(body) }),
  listRuns: () => request<{ activeRunId: number | null; runs: TestRunItem[] }>('/api/tests/runs'),
  getRunDetails: (id: number) =>
    request<{
      run: TestRunItem;
      results: TestResultItem[];
      healingEvents: Array<Record<string, unknown>>;
      failureLogs: Array<{
        id: number;
        test_result_id: number;
        console_logs_json: string;
        network_logs_json: string;
        dom_diff_json: string;
      }>;
    }>(`/api/tests/runs/${id}`),

  // Self-Healing
  getHealingHistory: () =>
    request<{
      summary: { total: number; healed: number; rejected: number; successRate: number; avgScore: number };
      events: HealingEventItem[];
    }>('/api/healing/history'),
  analyzeHealing: (body: {
    pageName: string;
    originalLocator: string;
    threshold: number;
    clustering: 'agglomerative' | 'kmeans';
  }) =>
    request<{
      id: number;
      pageName: string;
      originalLocator: string;
      replacementLocator: string | null;
      similarityScore: number;
      thresholdUsed: number;
      healed: boolean;
      status: string;
      method: string;
      clusterId: number;
      totalCandidatesInspected: number;
      topCandidates: HealingCandidate[];
      createdAt: string;
    }>('/api/healing/analyze', { method: 'POST', body: JSON.stringify(body) }),

  // Visual Seat Validation
  getVisualResults: () => request<{ results: VisualComparisonItem[] }>('/api/visual/results'),
  validateVisual: (body: {
    showtimeId: string;
    seatsToSelect: string[];
    bugInjection: boolean;
    updateBaseline: boolean;
    scenarioName?: string;
  }) =>
    request<{ result: VisualComparisonItem }>('/api/visual/validate', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // RCA
  getRcaReports: () => request<{ reports: RcaReportItem[] }>('/api/rca/reports'),
  analyzeRca: (body: { runId?: number; testResultId?: number }) =>
    request<{ analyzedCount: number; source: string; reports: RcaReportItem[]; message?: string }>(
      '/api/rca/analyze',
      { method: 'POST', body: JSON.stringify(body) }
    ),

  // Settings & Notifications & SUT
  getSettings: () =>
    request<{
      settings: Record<string, string>;
      llmStatus: LlmStatus;
      user: { id: number; email: string; name: string; role: string; avatar_initials: string };
    }>('/api/settings'),
  saveSettings: (body: { settings: Record<string, string>; geminiApiKey?: string; openaiApiKey?: string }) =>
    request<{ saved: boolean; llmStatus: LlmStatus }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  resetHistory: () => request<{ reset: boolean }>('/api/settings/reset-history', { method: 'POST' }),
  getNotifications: () => request<{ notifications: NotificationItem[] }>('/api/notifications'),
  markNotificationsRead: () => request<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' }),
  configureSut: (body: { locatorChange?: boolean; bugInjection?: boolean }) =>
    request<{ locatorChange: boolean; bugInjection: boolean }>('/api/sut/config', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  resetSut: () => request<{ ok: boolean }>('/api/sut/reset', { method: 'POST' }),
};
