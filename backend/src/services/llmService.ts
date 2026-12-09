import { ENV_DEFAULTS } from '../config';
import { getSetting } from '../db/init';

export type LlmProviderMode = 'fallback' | 'gemini' | 'openai';
export type TestTypeLabel = 'Positive' | 'Negative' | 'Boundary';
export type PriorityLabel = 'High' | 'Medium' | 'Low';
export type AppModule =
  | 'Login'
  | 'MovieList'
  | 'MovieDetails'
  | 'Showtime'
  | 'SeatMap'
  | 'Payment'
  | 'Confirmation';

export type TemplateAction =
  | 'login_valid'
  | 'login_invalid'
  | 'movie_search'
  | 'movie_genre_filter'
  | 'movie_details'
  | 'showtime_soldout_check'
  | 'seat_selection_price'
  | 'seat_booked_blocked'
  | 'seat_limit_exceeded'
  | 'seat_limit_boundary_6'
  | 'payment_invalid_card'
  | 'booking_e2e_confirmation';

export interface GeneratedTestCaseDraft {
  title: string;
  module: AppModule;
  testType: TestTypeLabel;
  priority: PriorityLabel;
  preconditions: string;
  steps: string[];
  testData: Record<string, string | number | string[]>;
  expectedResult: string;
  tags: string[];
  templateAction: TemplateAction;
  generationSource: string;
}

export type RcaCategory =
  | 'Locator change'
  | 'Application bug'
  | 'Data issue'
  | 'Timing issue'
  | 'Environment issue';

export type SeverityLabel = 'Critical' | 'High' | 'Medium' | 'Low';

export interface RcaPayload {
  failedTestId: string;
  testTitle: string;
  module: string;
  errorMessage: string;
  stackTrace: string;
  consoleLogs: Array<{ type: string; text: string }>;
  networkLogs: Array<{ method: string; url: string; status: number }>;
  domDiff: string;
}

export interface RcaAnalysisResult {
  category: RcaCategory;
  errorDescription: string;
  probableRootCause: string;
  suggestedFix: string;
  severity: SeverityLabel;
  confidence: number;
  linkedBugId: string;
  analysisSource: string;
}

const VALID_MODULES: AppModule[] = [
  'Login',
  'MovieList',
  'MovieDetails',
  'Showtime',
  'SeatMap',
  'Payment',
  'Confirmation',
];

const VALID_ACTIONS: TemplateAction[] = [
  'login_valid',
  'login_invalid',
  'movie_search',
  'movie_genre_filter',
  'movie_details',
  'showtime_soldout_check',
  'seat_selection_price',
  'seat_booked_blocked',
  'seat_limit_exceeded',
  'seat_limit_boundary_6',
  'payment_invalid_card',
  'booking_e2e_confirmation',
];

const MOVIE_CATALOG = [
  { id: 1, title: 'Interstellar Odyssey', showtimeId: 'ST-101', soldOutId: 'ST-103', price: 14 },
  { id: 2, title: 'Quantum Horizon', showtimeId: 'ST-201', soldOutId: 'ST-103', price: 12 },
  { id: 3, title: 'Neon Drift', showtimeId: 'ST-301', soldOutId: 'ST-103', price: 15 },
  { id: 4, title: 'The Last Symphony', showtimeId: 'ST-401', soldOutId: 'ST-103', price: 11 },
  { id: 5, title: 'Crimson Harbor', showtimeId: 'ST-501', soldOutId: 'ST-103', price: 13 },
  { id: 6, title: 'Skyward Chronicles', showtimeId: 'ST-601', soldOutId: 'ST-103', price: 10 },
];

export function getActiveLlmStatus(): {
  configuredProvider: LlmProviderMode;
  effectiveProvider: LlmProviderMode;
  sourceLabel: string;
  hasGeminiKey: boolean;
  hasOpenAiKey: boolean;
  geminiModel: string;
  openaiModel: string;
} {
  const configured = (getSetting('llm_provider', ENV_DEFAULTS.llmProvider) || 'fallback').toLowerCase();
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY);
  const hasOpenAiKey = Boolean(process.env.OPENAI_API_KEY);
  const geminiModel = getSetting('gemini_model', ENV_DEFAULTS.geminiModel);
  const openaiModel = getSetting('openai_model', ENV_DEFAULTS.openaiModel);

  let effectiveProvider: LlmProviderMode = 'fallback';
  let sourceLabel = 'Rule-Based Fallback';

  if (configured === 'gemini' && hasGeminiKey) {
    effectiveProvider = 'gemini';
    sourceLabel = `LLM (Gemini: ${geminiModel})`;
  } else if (configured === 'openai' && hasOpenAiKey) {
    effectiveProvider = 'openai';
    sourceLabel = `LLM (OpenAI: ${openaiModel})`;
  }

  return {
    configuredProvider: (['gemini', 'openai', 'fallback'].includes(configured)
      ? configured
      : 'fallback') as LlmProviderMode,
    effectiveProvider,
    sourceLabel,
    hasGeminiKey,
    hasOpenAiKey,
    geminiModel,
    openaiModel,
  };
}

async function callExternalJson(
  provider: 'gemini' | 'openai',
  model: string,
  systemPrompt: string,
  userPrompt: string
): Promise<unknown> {
  if (provider === 'gemini') {
    const apiKey = process.env.GEMINI_API_KEY || '';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
        generationConfig: {
          temperature: 0.15,
          responseMimeType: 'application/json',
        },
      }),
    });
    if (!response.ok) {
      throw new Error(`Gemini API HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`);
    }
    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    return JSON.parse(text);
  }

  const apiKey = process.env.OPENAI_API_KEY || '';
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.15,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  if (!response.ok) {
    throw new Error(`OpenAI API HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`);
  }
  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content || '{}';
  return JSON.parse(text);
}

function normalizePriority(p: string | undefined, fallback: PriorityLabel = 'High'): PriorityLabel {
  const lower = String(p || '').toLowerCase();
  if (lower === 'high' || lower === 'p0') return 'High';
  if (lower === 'medium' || lower === 'p1') return 'Medium';
  if (lower === 'low' || lower === 'p2') return 'Low';
  return fallback;
}

function normalizeTestType(t: string | undefined, fallback: TestTypeLabel = 'Positive'): TestTypeLabel {
  const lower = String(t || '').toLowerCase();
  if (lower === 'negative') return 'Negative';
  if (lower === 'boundary') return 'Boundary';
  return fallback;
}

function parseSeatsFromScenario(text: string): string[] {
  const matches = text.toUpperCase().match(/\b([A-J](?:10|[1-9]))\b/g);
  if (!matches || matches.length === 0) return ['E7', 'E8'];
  const booked = new Set(['A1', 'A2', 'A3', 'B5', 'B6', 'C4', 'C5', 'D7', 'D8', 'E5', 'E6', 'F3', 'G8', 'H2']);
  const unique = Array.from(new Set(matches));
  // Keep user-specified seats even if booked when testing booked seat scenarios, otherwise prefer them
  return unique;
}

function pickMovieFromScenario(text: string) {
  const lower = text.toLowerCase();
  return MOVIE_CATALOG.find((m) => lower.includes(m.title.toLowerCase())) || MOVIE_CATALOG[0];
}

function buildRuleBasedTestCases(params: {
  scenario: string;
  appUrl: string;
  testingType: string;
  priority: string;
  variations: number;
}): GeneratedTestCaseDraft[] {
  const { scenario, appUrl, testingType, priority, variations } = params;
  const lower = scenario.toLowerCase();
  const seats = parseSeatsFromScenario(scenario);
  const movie = pickMovieFromScenario(scenario);
  const bookedSet = new Set(['A1', 'A2', 'A3', 'B5', 'B6', 'C4', 'C5', 'D7', 'D8', 'E5', 'E6', 'F3', 'G8', 'H2']);
  const availableSeats = seats.filter((s) => !bookedSet.has(s));
  const chosenSeats = availableSeats.length > 0 ? availableSeats : ['E7', 'E8'];
  const expectedTotal = `$${(chosenSeats.length * movie.price).toFixed(2)}`;
  const reqType = testingType.toLowerCase();
  const reqPriority = priority === 'Mixed' ? undefined : normalizePriority(priority, 'High');

  const pool: GeneratedTestCaseDraft[] = [];

  // Positive: Full E2E or core flow matching user's exact scenario
  if (lower.includes('book') || lower.includes('pay') || lower.includes('confirm') || lower.includes('seat') || lower.includes('movie')) {
    pool.push({
      title: `Book seats ${chosenSeats.join(' and ')} for ${movie.title} and pay by card`,
      module: 'Confirmation',
      testType: 'Positive',
      priority: reqPriority || 'High',
      preconditions: `Demo SUT is running at ${appUrl}; user alice@cinebook.com is registered; seats ${chosenSeats.join(', ')} are available on ${movie.showtimeId}.`,
      steps: [
        'Navigate to CineBook Pro login page and sign in as alice@cinebook.com.',
        `Select movie "${movie.title}" and click Select Showtime.`,
        `Choose showtime ${movie.showtimeId} to open the 10x10 seat map.`,
        `Select seats ${chosenSeats.join(' and ')} and verify dynamic total equals ${expectedTotal}.`,
        'Proceed to Payment, submit valid card details, and verify Booking ID (CB-*) is displayed.',
      ],
      testData: {
        movieId: movie.id,
        showtimeId: movie.showtimeId,
        seats: chosenSeats,
        expectedTotal,
      },
      expectedResult: `Booking ID starting with CB- is displayed along with confirmed total ${expectedTotal}.`,
      tags: ['@smoke', '@regression'],
      templateAction: 'booking_e2e_confirmation',
      generationSource: 'Rule-Based Fallback',
    });
  }

  // Positive: Valid Login
  pool.push({
    title: 'Authenticate registered user with valid credentials',
    module: 'Login',
    testType: 'Positive',
    priority: reqPriority || 'High',
    preconditions: `User alice@cinebook.com exists in CineBook Pro SQLite database at ${appUrl}.`,
    steps: [
      'Open CineBook Pro login screen.',
      'Enter valid email alice@cinebook.com and password Cinema@123.',
      'Click Sign In button.',
      'Verify Now Showing movie catalog loads with 6 movies.',
    ],
    testData: { email: 'alice@cinebook.com', password: 'Cinema@123' },
    expectedResult: 'User is signed in and redirected to the Now Showing catalog.',
    tags: ['@smoke', '@regression'],
    templateAction: 'login_valid',
    generationSource: 'Rule-Based Fallback',
  });

  // Positive: Seat Selection & Price
  pool.push({
    title: `Select seats ${chosenSeats.join(', ')} and validate seat map counts and total price`,
    module: 'SeatMap',
    testType: 'Positive',
    priority: reqPriority || 'High',
    preconditions: `User is logged in and viewing ${movie.showtimeId} 10x10 seat map.`,
    steps: [
      `Open seat selection map for ${movie.title} (${movie.showtimeId}).`,
      'Verify initial counts: 86 available, 14 booked, 0 selected.',
      `Select seats ${chosenSeats.join(', ')}.`,
      `Verify selected count is ${chosenSeats.length} and total price is ${expectedTotal}.`,
    ],
    testData: { showtimeId: movie.showtimeId, seats: chosenSeats, expectedTotal },
    expectedResult: `Selected seat counter updates to ${chosenSeats.length} and total price displays ${expectedTotal}.`,
    tags: ['@smoke', '@regression'],
    templateAction: 'seat_selection_price',
    generationSource: 'Rule-Based Fallback',
  });

  // Negative: Invalid Card Payment
  pool.push({
    title: 'Reject card payment with malformed card number and invalid CVV',
    module: 'Payment',
    testType: 'Negative',
    priority: reqPriority || 'High',
    preconditions: `User has selected seats ${chosenSeats.join(', ')} on ${movie.showtimeId} and navigated to Payment.`,
    steps: [
      `Select seats ${chosenSeats.join(', ')} and click Proceed to Payment.`,
      'Enter invalid 4-digit card number "1234" and 1-digit CVV "9".',
      'Click Pay Now button.',
      'Verify payment validation error banner appears and booking is blocked.',
    ],
    testData: { seats: chosenSeats, cardNumber: '1234', cvv: '9' },
    expectedResult: 'Payment error alert is displayed and confirmation page is not reached.',
    tags: ['@regression'],
    templateAction: 'payment_invalid_card',
    generationSource: 'Rule-Based Fallback',
  });

  // Negative: Already-Booked Seat Protection
  pool.push({
    title: 'Prevent selection of already-booked seat A1 on seat map',
    module: 'SeatMap',
    testType: 'Negative',
    priority: reqPriority || 'High',
    preconditions: `Seat A1 is pre-booked on showtime ${movie.showtimeId}.`,
    steps: [
      `Navigate to 10x10 seat map for ${movie.showtimeId}.`,
      'Locate pre-booked seat A1.',
      'Verify seat A1 has data-status="booked" and disabled state.',
    ],
    testData: { showtimeId: movie.showtimeId, bookedSeat: 'A1' },
    expectedResult: 'Already-booked seat A1 remains disabled and cannot be selected.',
    tags: ['@regression'],
    templateAction: 'seat_booked_blocked',
    generationSource: 'Rule-Based Fallback',
  });

  // Negative: Invalid Login
  pool.push({
    title: 'Reject invalid login credentials with authentication error alert',
    module: 'Login',
    testType: 'Negative',
    priority: reqPriority || 'High',
    preconditions: `Login page is loaded at ${appUrl}.`,
    steps: [
      'Open CineBook Pro login page.',
      'Enter wrong@cinebook.com and invalid password badpass.',
      'Click Sign In.',
      'Verify error banner is visible and user remains on login page.',
    ],
    testData: { email: 'wrong@cinebook.com', password: 'badpass' },
    expectedResult: 'Authentication error alert is displayed; access to catalog is denied.',
    tags: ['@regression'],
    templateAction: 'login_invalid',
    generationSource: 'Rule-Based Fallback',
  });

  // Boundary: Maximum 6 seats boundary pass
  pool.push({
    title: 'Allow exact upper boundary of 6 selected seats with accurate total',
    module: 'SeatMap',
    testType: 'Boundary',
    priority: reqPriority || 'Medium',
    preconditions: 'User is on Quantum Horizon showtime ST-201 ($12.00/seat).',
    steps: [
      'Sign in and open seat map for ST-201.',
      'Select exactly 6 available seats: G1, G2, G3, G4, G5, G6.',
      'Verify selected count equals 6, total price equals $72.00, and Proceed to Payment is enabled.',
    ],
    testData: { movieId: 2, showtimeId: 'ST-201', seats: ['G1', 'G2', 'G3', 'G4', 'G5', 'G6'], expectedTotal: '$72.00' },
    expectedResult: 'Upper boundary of 6 seats succeeds with $72.00 total.',
    tags: ['@regression'],
    templateAction: 'seat_limit_boundary_6',
    generationSource: 'Rule-Based Fallback',
  });

  // Boundary: Exceeding 6 seats (7th seat)
  pool.push({
    title: 'Block selecting a 7th seat beyond the maximum 6-seat booking limit',
    module: 'SeatMap',
    testType: 'Boundary',
    priority: reqPriority || 'High',
    preconditions: `User is on ${movie.showtimeId} seat map with 6 seats already selected.`,
    steps: [
      `Open seat map for ${movie.showtimeId}.`,
      'Select 6 available seats C1, C2, C3, D1, D2, D3.',
      'Attempt to click a 7th seat D4.',
      'Verify max-6 seat validation error alert is displayed and selected count stays 6.',
    ],
    testData: { showtimeId: movie.showtimeId, seats: ['C1', 'C2', 'C3', 'D1', 'D2', 'D3', 'D4'] },
    expectedResult: '7th seat selection is rejected and seat error alert is displayed.',
    tags: ['@regression'],
    templateAction: 'seat_limit_exceeded',
    generationSource: 'Rule-Based Fallback',
  });

  // Negative: Sold-out showtime
  pool.push({
    title: 'Disable sold-out showtime ST-103 while allowing active showtime selection',
    module: 'Showtime',
    testType: 'Negative',
    priority: reqPriority || 'Medium',
    preconditions: 'Showtime ST-103 for Interstellar Odyssey is marked sold out.',
    steps: [
      'Sign in and open Interstellar Odyssey showtimes.',
      'Verify sold-out showtime button ST-103 is disabled.',
      'Click Choose Seats on available showtime ST-101.',
      'Verify 10x10 seat grid opens.',
    ],
    testData: { movieId: 1, availableShowtimeId: 'ST-101', soldOutShowtimeId: 'ST-103' },
    expectedResult: 'Sold-out showtime cannot be selected; available showtime proceeds to seat map.',
    tags: ['@regression'],
    templateAction: 'showtime_soldout_check',
    generationSource: 'Rule-Based Fallback',
  });

  // Positive: Movie search
  pool.push({
    title: 'Filter movie catalog via search query and open movie details',
    module: 'MovieList',
    testType: 'Positive',
    priority: reqPriority || 'Medium',
    preconditions: 'User is signed in on the Now Showing movie catalog.',
    steps: [
      'Enter "Quantum" in the movie search box.',
      'Click Search button.',
      'Verify catalog narrows to 1 result ("Quantum Horizon").',
    ],
    testData: { query: 'Quantum', expectedTitle: 'Quantum Horizon', expectedCount: 1 },
    expectedResult: 'Only Quantum Horizon is rendered in the movie grid.',
    tags: ['@smoke', '@regression'],
    templateAction: 'movie_search',
    generationSource: 'Rule-Based Fallback',
  });

  let filtered = pool;
  if (reqType !== 'all') {
    const exactMatches = pool.filter((tc) => tc.testType.toLowerCase() === reqType);
    if (exactMatches.length > 0) {
      filtered = exactMatches;
    }
  }

  // If user requested more variations than filtered matches, top up cleanly with distinct variations
  const result: GeneratedTestCaseDraft[] = [];
  for (let i = 0; i < variations; i++) {
    const template = filtered[i % filtered.length];
    const suffix = i >= filtered.length ? ` (Variation ${Math.floor(i / filtered.length) + 1})` : '';
    result.push({
      ...template,
      title: `${template.title}${suffix}`,
      priority: reqPriority || template.priority,
    });
  }
  return result;
}

export async function generateTestCasesWithAi(params: {
  scenario: string;
  appUrl: string;
  testingType: string;
  priority: string;
  variations: number;
}): Promise<{
  cases: GeneratedTestCaseDraft[];
  source: string;
  usedFallback: boolean;
  fallbackReason?: string;
}> {
  const status = getActiveLlmStatus();
  if (status.effectiveProvider === 'fallback') {
    return {
      cases: buildRuleBasedTestCases(params),
      source: 'Rule-Based Fallback',
      usedFallback: true,
      fallbackReason:
        status.configuredProvider === 'fallback'
          ? 'Configured to use Rule-Based Fallback.'
          : `${status.configuredProvider.toUpperCase()} API key is not configured on the server; used Rule-Based Fallback.`,
    };
  }

  const model = status.effectiveProvider === 'gemini' ? status.geminiModel : status.openaiModel;
  const systemPrompt = `You are a senior QA automation architect designing Playwright tests for CineBook Pro (a movie ticket booking web app).
Movies in SUT:
1: Interstellar Odyssey ($14, showtime ST-101, soldOut ST-103)
2: Quantum Horizon ($12, showtime ST-201)
3: Neon Drift ($15, showtime ST-301)
4: The Last Symphony ($11, showtime ST-401)
5: Crimson Harbor ($13, showtime ST-501)
6: Skyward Chronicles ($10, showtime ST-601, Animation)
Pre-booked seats on every active showtime: A1, A2, A3, B5, B6, C4, C5, D7, D8, E5, E6, F3, G8, H2 (14 booked, 86 available). Seats like E7, E8, C1, C2, F1, F2, G1..G6 are available. Max 6 seats per booking. Demo user: alice@cinebook.com / Cinema@123.

Return STRICT JSON:
{
  "testCases": [
    {
      "title": "...",
      "module": "Login|MovieList|MovieDetails|Showtime|SeatMap|Payment|Confirmation",
      "testType": "Positive|Negative|Boundary",
      "priority": "High|Medium|Low",
      "preconditions": "...",
      "steps": ["step 1", "step 2"],
      "testData": { "movieId": 1, "showtimeId": "ST-101", "seats": ["E7","E8"], "expectedTotal": "$28.00" },
      "expectedResult": "...",
      "tags": ["@smoke", "@regression"],
      "templateAction": "login_valid|login_invalid|movie_search|movie_genre_filter|movie_details|showtime_soldout_check|seat_selection_price|seat_booked_blocked|seat_limit_exceeded|seat_limit_boundary_6|payment_invalid_card|booking_e2e_confirmation"
    }
  ]
}
Generate exactly ${params.variations} test cases tailored to the scenario, respecting testingType="${params.testingType}" and priority="${params.priority}".`;

  try {
    const parsed = (await callExternalJson(
      status.effectiveProvider,
      model,
      systemPrompt,
      `Scenario: ${params.scenario}\nTarget URL: ${params.appUrl}`
    )) as { testCases?: Array<Partial<GeneratedTestCaseDraft>> };

    if (!parsed || !Array.isArray(parsed.testCases) || parsed.testCases.length === 0) {
      throw new Error('LLM returned empty testCases array.');
    }

    const normalized: GeneratedTestCaseDraft[] = parsed.testCases.slice(0, params.variations).map((raw, idx) => {
      const mod = VALID_MODULES.includes(raw.module as AppModule) ? (raw.module as AppModule) : 'Confirmation';
      const act = VALID_ACTIONS.includes(raw.templateAction as TemplateAction)
        ? (raw.templateAction as TemplateAction)
        : 'booking_e2e_confirmation';
      return {
        title: String(raw.title || `Generated Test Case ${idx + 1}`),
        module: mod,
        testType: normalizeTestType(raw.testType, 'Positive'),
        priority: normalizePriority(raw.priority, 'High'),
        preconditions: String(raw.preconditions || `CineBook Pro SUT accessible at ${params.appUrl}.`),
        steps: Array.isArray(raw.steps) && raw.steps.length > 0 ? raw.steps.map(String) : ['Execute booking workflow step.'],
        testData: (raw.testData && typeof raw.testData === 'object' ? raw.testData : {}) as Record<
          string,
          string | number | string[]
        >,
        expectedResult: String(raw.expectedResult || 'Expected booking behavior succeeds.'),
        tags: Array.isArray(raw.tags) && raw.tags.length > 0 ? raw.tags.map(String) : ['@regression'],
        templateAction: act,
        generationSource: status.sourceLabel,
      };
    });

    return {
      cases: normalized,
      source: status.sourceLabel,
      usedFallback: false,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return {
      cases: buildRuleBasedTestCases(params),
      source: 'Rule-Based Fallback',
      usedFallback: true,
      fallbackReason: `External LLM failed (${reason}); generated via Rule-Based Fallback.`,
    };
  }
}

function deterministicRca(payload: RcaPayload): RcaAnalysisResult {
  const errLower = `${payload.errorMessage} ${payload.testTitle}`.toLowerCase();
  const full = `${payload.errorMessage} ${payload.stackTrace} ${payload.domDiff} ${payload.networkLogs
    .map((n) => `${n.method} ${n.url} ${n.status}`)
    .join(' ')}`.toLowerCase();

  // Check Environment / Connection errors first
  if (
    full.includes('econnrefused') ||
    full.includes('err_connection_refused') ||
    full.includes('net::err_') ||
    full.includes('502') ||
    full.includes('503')
  ) {
    return {
      category: 'Environment issue',
      errorDescription: payload.errorMessage.split('\n')[0].slice(0, 260),
      probableRootCause:
        'Target SUT or backend microservice endpoint refused connection or returned 502/503 during browser test execution.',
      suggestedFix:
        'Verify CineBook Pro SUT (port 3100) and FastAPI ML service (port 8100) pass /api/health checks before running Playwright.',
      severity: 'Critical',
      confidence: 0.95,
      linkedBugId: '',
      analysisSource: 'Deterministic Fallback',
    };
  }

  // Known SUT application defects (BUG-01..BUG-08)
  if (errLower.includes('bug-01') || errLower.includes('pre-booked seat') || errLower.includes('tobedisabled') && errLower.includes('seat')) {
    return {
      category: 'Application bug',
      errorDescription: payload.errorMessage.split('\n')[0].slice(0, 260),
      probableRootCause:
        'Pre-booked seat button remained interactive instead of disabled in SeatSelection view (BUG-01: booked_seat_selectable).',
      suggestedFix:
        'Enforce disabled={seat.status === "booked"} and block click handler for booked seats in sut/client/src/App.tsx and POST /api/bookings.',
      severity: 'Critical',
      confidence: 0.97,
      linkedBugId: 'BUG-01',
      analysisSource: 'Deterministic Fallback',
    };
  }

  if (
    errLower.includes('bug-02') ||
    errLower.includes('$28.00') ||
    errLower.includes('$72.00') ||
    errLower.includes('total price') ||
    errLower.includes('confirmed total')
  ) {
    return {
      category: 'Application bug',
      errorDescription: payload.errorMessage.split('\n')[0].slice(0, 260),
      probableRootCause:
        'Ticket total calculation includes an erroneous +$15.00 phantom surcharge on selected seats (BUG-02: wrong_total_price).',
      suggestedFix:
        'Update computeTotal() in sut/client/src/App.tsx and POST /api/bookings in sut/server.js to calculate selectedSeats.length * unitPrice.',
      severity: 'Critical',
      confidence: 0.98,
      linkedBugId: 'BUG-02',
      analysisSource: 'Deterministic Fallback',
    };
  }

  if (errLower.includes('bug-03') || errLower.includes('7th seat') || errLower.includes('max 6') || errLower.includes('maximum 6')) {
    return {
      category: 'Application bug',
      errorDescription: payload.errorMessage.split('\n')[0].slice(0, 260),
      probableRootCause:
        'Seat selection logic allowed selecting more than 6 seats without raising the validation error alert (BUG-03: no_seat_limit_validation).',
      suggestedFix:
        'Restore selectedSeats.length >= 6 guard in toggleSeat() and enforce seats.length <= 6 in POST /api/bookings.',
      severity: 'High',
      confidence: 0.96,
      linkedBugId: 'BUG-03',
      analysisSource: 'Deterministic Fallback',
    };
  }

  if (errLower.includes('bug-04') || errLower.includes('confirmation banner') || errLower.includes('booking reference') || errLower.includes('cb-')) {
    return {
      category: 'Application bug',
      errorDescription: payload.errorMessage.split('\n')[0].slice(0, 260),
      probableRootCause:
        'Booking confirmation screen omitted the confirmation status banner and CB-* booking reference ID (BUG-04: missing_confirmation).',
      suggestedFix:
        'Ensure POST /api/bookings returns non-empty bookingRef and render #confirmation-banner + #booking-reference unconditionally upon booking success.',
      severity: 'Critical',
      confidence: 0.97,
      linkedBugId: 'BUG-04',
      analysisSource: 'Deterministic Fallback',
    };
  }

  if (errLower.includes('bug-05') || errLower.includes('empty login') || errLower.includes('invalid credentials') || errLower.includes('authentication error')) {
    return {
      category: 'Application bug',
      errorDescription: payload.errorMessage.split('\n')[0].slice(0, 260),
      probableRootCause:
        'Authentication endpoint bypassed email/password validation for empty or invalid credentials (BUG-05: empty_login_bypass).',
      suggestedFix:
        'Reject empty or invalid credentials with HTTP 400/401 in POST /api/auth/login and surface #login-error alert.',
      severity: 'Critical',
      confidence: 0.96,
      linkedBugId: 'BUG-05',
      analysisSource: 'Deterministic Fallback',
    };
  }

  if (errLower.includes('bug-06') || errLower.includes('search') || errLower.includes('genre filter')) {
    return {
      category: 'Application bug',
      errorDescription: payload.errorMessage.split('\n')[0].slice(0, 260),
      probableRootCause:
        'Movie catalog endpoint ignored query/genre parameters and returned all 6 movies unfiltered (BUG-06: broken_movie_search).',
      suggestedFix: 'Apply case-insensitive title and genre filtering inside GET /api/movies in sut/server.js.',
      severity: 'Medium',
      confidence: 0.95,
      linkedBugId: 'BUG-06',
      analysisSource: 'Deterministic Fallback',
    };
  }

  if (errLower.includes('bug-07') || errLower.includes('invalid card') || errLower.includes('payment error') || errLower.includes('cvv')) {
    return {
      category: 'Application bug',
      errorDescription: payload.errorMessage.split('\n')[0].slice(0, 260),
      probableRootCause:
        'Payment form and API accepted malformed card number / CVV without validation error (BUG-07: invalid_card_accepted).',
      suggestedFix:
        'Enforce 16-digit PAN, MM/YY expiry, and 3-digit CVV validation in handlePayment() and POST /api/bookings.',
      severity: 'Critical',
      confidence: 0.97,
      linkedBugId: 'BUG-07',
      analysisSource: 'Deterministic Fallback',
    };
  }

  if (errLower.includes('bug-08') || errLower.includes('sold-out') || errLower.includes('sold out') || errLower.includes('st-103')) {
    return {
      category: 'Application bug',
      errorDescription: payload.errorMessage.split('\n')[0].slice(0, 260),
      probableRootCause:
        'Sold-out showtime ST-103 button remained enabled instead of disabled (BUG-08: showtime_soldout_selectable).',
      suggestedFix: 'Disable showtime button whenever showtime.sold_out === 1 in sut/client/src/App.tsx.',
      severity: 'High',
      confidence: 0.96,
      linkedBugId: 'BUG-08',
      analysisSource: 'Deterministic Fallback',
    };
  }

  // Locator change detection
  if (
    full.includes('locator(') ||
    full.includes('strict mode violation') ||
    (full.includes('waiting for') && (full.includes('#') || full.includes('data-testid')))
  ) {
    return {
      category: 'Locator change',
      errorDescription: payload.errorMessage.split('\n')[0].slice(0, 260),
      probableRootCause:
        'Target DOM selector changed or was refactored in the UI, and self-healing was disabled or similarity fell below threshold.',
      suggestedFix:
        'Enable ML Self-Healing, refresh baseline DOM snapshots via a clean run, or update the Page Object selector.',
      severity: 'High',
      confidence: 0.89,
      linkedBugId: '',
      analysisSource: 'Deterministic Fallback',
    };
  }

  // Data issue detection
  if (full.includes('404') || full.includes('409') || full.includes('already booked') || full.includes('not found') || full.includes('seed')) {
    return {
      category: 'Data issue',
      errorDescription: payload.errorMessage.split('\n')[0].slice(0, 260),
      probableRootCause:
        'Test data precondition mismatch: requested seat was already booked or showtime/movie seed record was modified.',
      suggestedFix: 'Reset SUT SQLite database via POST /api/reset before executing deterministic regression tests.',
      severity: 'Medium',
      confidence: 0.87,
      linkedBugId: '',
      analysisSource: 'Deterministic Fallback',
    };
  }

  // Timing issue detection
  if (full.includes('timeout') || full.includes('exceeded') || full.includes('navigation')) {
    return {
      category: 'Timing issue',
      errorDescription: payload.errorMessage.split('\n')[0].slice(0, 260),
      probableRootCause:
        'Asynchronous API response or React view transition did not settle within Playwright action/expect timeout.',
      suggestedFix:
        'Wait explicitly for [data-page] transition or network response resolution before asserting element state.',
      severity: 'Medium',
      confidence: 0.85,
      linkedBugId: '',
      analysisSource: 'Deterministic Fallback',
    };
  }

  return {
    category: 'Application bug',
    errorDescription: payload.errorMessage.split('\n')[0].slice(0, 260) || 'Assertion failed',
    probableRootCause: `Functional assertion mismatch in ${payload.module}: ${payload.errorMessage.slice(0, 180)}`,
    suggestedFix: 'Inspect failure screenshot, network logs, and DOM snapshot to fix application logic.',
    severity: 'High',
    confidence: 0.82,
    linkedBugId: '',
    analysisSource: 'Deterministic Fallback',
  };
}

export async function analyzeFailureWithAi(payload: RcaPayload): Promise<RcaAnalysisResult> {
  const status = getActiveLlmStatus();
  if (status.effectiveProvider === 'fallback') {
    return deterministicRca(payload);
  }

  const model = status.effectiveProvider === 'gemini' ? status.geminiModel : status.openaiModel;
  const systemPrompt = `You are a senior software quality root-cause analyst.
Classify the test failure into EXACTLY ONE category:
"Locator change" | "Application bug" | "Data issue" | "Timing issue" | "Environment issue".
Return STRICT JSON:
{
  "category": "Locator change|Application bug|Data issue|Timing issue|Environment issue",
  "errorDescription": "concise summary",
  "probableRootCause": "detailed technical cause",
  "suggestedFix": "actionable remediation",
  "severity": "Critical|High|Medium|Low",
  "confidence": 0.93,
  "linkedBugId": "BUG-01..BUG-08 or empty string"
}`;

  try {
    const parsed = (await callExternalJson(
      status.effectiveProvider,
      model,
      systemPrompt,
      JSON.stringify(payload, null, 2)
    )) as Partial<RcaAnalysisResult>;

    const validCategories: RcaCategory[] = [
      'Locator change',
      'Application bug',
      'Data issue',
      'Timing issue',
      'Environment issue',
    ];
    const category = validCategories.includes(parsed.category as RcaCategory)
      ? (parsed.category as RcaCategory)
      : 'Application bug';
    const validSev: SeverityLabel[] = ['Critical', 'High', 'Medium', 'Low'];
    const severity = validSev.includes(parsed.severity as SeverityLabel)
      ? (parsed.severity as SeverityLabel)
      : 'High';

    if (parsed.probableRootCause && parsed.suggestedFix) {
      return {
        category,
        errorDescription: String(parsed.errorDescription || payload.errorMessage.split('\n')[0]).slice(0, 260),
        probableRootCause: String(parsed.probableRootCause),
        suggestedFix: String(parsed.suggestedFix),
        severity,
        confidence: Math.min(1, Math.max(0.1, Number(parsed.confidence ?? 0.9))),
        linkedBugId: String(parsed.linkedBugId || ''),
        analysisSource: status.sourceLabel,
      };
    }
    throw new Error('Incomplete RCA JSON returned from LLM.');
  } catch {
    return deterministicRca(payload);
  }
}
