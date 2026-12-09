import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { PATHS, PROJECT_ROOT } from '../config';
import { getDb } from '../db/database';
import { addNotification } from '../db/init';
import {
  AppModule,
  generateTestCasesWithAi,
  PriorityLabel,
  TemplateAction,
  TestTypeLabel,
} from './llmService';

export interface TestCaseRow {
  id: number;
  test_code: string;
  scenario_id: number | null;
  title: string;
  module: string;
  test_type: string;
  priority: string;
  preconditions: string;
  steps_json: string;
  test_data_json: string;
  expected_result: string;
  actual_result: string;
  status: string;
  generation_source: string;
  tags_json: string;
  template_action: string;
  spec_file: string;
  tsc_valid: number | null;
  dry_run_valid: number | null;
  created_at: string;
  updated_at: string;
}

export interface TestCaseDto {
  id: number;
  testCode: string;
  scenarioId: number | null;
  title: string;
  module: AppModule;
  testType: TestTypeLabel;
  priority: PriorityLabel;
  preconditions: string;
  steps: string[];
  testData: Record<string, unknown>;
  expectedResult: string;
  actualResult: string;
  status: string;
  generationSource: string;
  tags: string[];
  templateAction: TemplateAction;
  specFile: string;
  tscValid: boolean | null;
  dryRunValid: boolean | null;
  createdAt: string;
  updatedAt: string;
}

function rowToDto(r: TestCaseRow): TestCaseDto {
  return {
    id: r.id,
    testCode: r.test_code,
    scenarioId: r.scenario_id,
    title: r.title,
    module: r.module as AppModule,
    testType: r.test_type as TestTypeLabel,
    priority: r.priority as PriorityLabel,
    preconditions: r.preconditions,
    steps: JSON.parse(r.steps_json || '[]') as string[],
    testData: JSON.parse(r.test_data_json || '{}') as Record<string, unknown>,
    expectedResult: r.expected_result,
    actualResult: r.actual_result || '',
    status: r.status,
    generationSource: r.generation_source,
    tags: JSON.parse(r.tags_json || '[]') as string[],
    templateAction: r.template_action as TemplateAction,
    specFile: r.spec_file || '',
    tscValid: r.tsc_valid === null ? null : Boolean(r.tsc_valid),
    dryRunValid: r.dry_run_valid === null ? null : Boolean(r.dry_run_valid),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function nextTestCode(): string {
  const db = getDb();
  const rows = db.prepare('SELECT test_code FROM test_cases').all() as Array<{ test_code: string }>;
  let maxNum = 0;
  for (const row of rows) {
    const match = row.test_code.match(/(\d+)$/);
    if (match) {
      maxNum = Math.max(maxNum, Number(match[1]));
    }
  }
  return `TC-${String(maxNum + 1).padStart(3, '0')}`;
}

export function listTestCases(): TestCaseDto[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM test_cases ORDER BY id DESC').all() as unknown as TestCaseRow[];
  return rows.map(rowToDto);
}

export function listScenarios() {
  const db = getDb();
  return db.prepare('SELECT * FROM test_scenarios ORDER BY id DESC LIMIT 30').all();
}

export async function generateAndSaveTestCases(input: {
  scenario: string;
  appUrl: string;
  testingType: string;
  priority: string;
  variations: number;
}) {
  const db = getDb();
  const now = new Date().toISOString();
  const title = input.scenario.trim().slice(0, 80) || 'Movie Booking Scenario';

  const scenRes = db
    .prepare(
      'INSERT INTO test_scenarios (title, plain_english, app_url, testing_type, priority, variations, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(title, input.scenario, input.appUrl, input.testingType, input.priority, input.variations, now);

  const scenarioId = Number(scenRes.lastInsertRowid);
  const aiResult = await generateTestCasesWithAi(input);

  const insertTc = db.prepare(`
    INSERT INTO test_cases (
      test_code, scenario_id, title, module, test_type, priority, preconditions,
      steps_json, test_data_json, expected_result, actual_result, status,
      generation_source, tags_json, template_action, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'Not Run', ?, ?, ?, ?, ?)
  `);

  const createdIds: number[] = [];
  for (const draft of aiResult.cases) {
    const code = nextTestCode();
    const res = insertTc.run(
      code,
      scenarioId,
      draft.title,
      draft.module,
      draft.testType,
      draft.priority,
      draft.preconditions,
      JSON.stringify(draft.steps),
      JSON.stringify(draft.testData),
      draft.expectedResult,
      draft.generationSource,
      JSON.stringify(draft.tags),
      draft.templateAction,
      now,
      now
    );
    createdIds.push(Number(res.lastInsertRowid));
  }

  const created = createdIds
    .map((id) => db.prepare('SELECT * FROM test_cases WHERE id = ?').get(id) as unknown as TestCaseRow)
    .filter(Boolean)
    .map(rowToDto);

  addNotification(
    'Test Cases Generated',
    `Generated ${created.length} test cases via ${aiResult.source}.`,
    aiResult.usedFallback ? 'info' : 'success'
  );

  return {
    scenarioId,
    source: aiResult.source,
    usedFallback: aiResult.usedFallback,
    fallbackReason: aiResult.fallbackReason,
    testCases: created,
  };
}

export function createManualTestCase(input: {
  title: string;
  module: AppModule;
  testType: TestTypeLabel;
  priority: PriorityLabel;
  preconditions: string;
  steps: string[];
  expectedResult: string;
  tags?: string[];
  testData?: Record<string, unknown>;
  templateAction?: TemplateAction;
}): TestCaseDto {
  const db = getDb();
  const now = new Date().toISOString();
  const code = nextTestCode();

  const res = db
    .prepare(
      `INSERT INTO test_cases (
        test_code, scenario_id, title, module, test_type, priority, preconditions,
        steps_json, test_data_json, expected_result, actual_result, status,
        generation_source, tags_json, template_action, created_at, updated_at
      ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, '', 'Not Run', 'Manual Entry', ?, ?, ?, ?)`
    )
    .run(
      code,
      input.title,
      input.module,
      input.testType,
      input.priority,
      input.preconditions || 'CineBook Pro SUT is accessible.',
      JSON.stringify(input.steps.length > 0 ? input.steps : ['Execute workflow']),
      JSON.stringify(input.testData || {}),
      input.expectedResult,
      JSON.stringify(input.tags || ['@regression']),
      input.templateAction || 'booking_e2e_confirmation',
      now,
      now
    );

  const row = db
    .prepare('SELECT * FROM test_cases WHERE id = ?')
    .get(Number(res.lastInsertRowid)) as unknown as TestCaseRow;
  return rowToDto(row);
}

export function updateTestCase(
  id: number,
  patch: Partial<{
    title: string;
    module: string;
    testType: string;
    priority: string;
    preconditions: string;
    steps: string[];
    expectedResult: string;
    tags: string[];
    testData: Record<string, unknown>;
    templateAction: string;
  }>
): TestCaseDto | null {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM test_cases WHERE id = ?').get(id) as unknown as TestCaseRow | undefined;
  if (!existing) return null;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE test_cases SET
      title = ?, module = ?, test_type = ?, priority = ?, preconditions = ?,
      steps_json = ?, test_data_json = ?, expected_result = ?, tags_json = ?,
      template_action = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    patch.title ?? existing.title,
    patch.module ?? existing.module,
    patch.testType ?? existing.test_type,
    patch.priority ?? existing.priority,
    patch.preconditions ?? existing.preconditions,
    patch.steps ? JSON.stringify(patch.steps) : existing.steps_json,
    patch.testData ? JSON.stringify(patch.testData) : existing.test_data_json,
    patch.expectedResult ?? existing.expected_result,
    patch.tags ? JSON.stringify(patch.tags) : existing.tags_json,
    patch.templateAction ?? existing.template_action,
    now,
    id
  );

  const updated = db.prepare('SELECT * FROM test_cases WHERE id = ?').get(id) as unknown as TestCaseRow;
  return rowToDto(updated);
}

export function deleteTestCase(id: number): boolean {
  const db = getDb();
  const res = db.prepare('DELETE FROM test_cases WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export async function regenerateForScenario(scenarioId: number) {
  const db = getDb();
  const scen = db.prepare('SELECT * FROM test_scenarios WHERE id = ?').get(scenarioId) as
    | {
        id: number;
        plain_english: string;
        app_url: string;
        testing_type: string;
        priority: string;
        variations: number;
      }
    | undefined;
  if (!scen) {
    throw new Error(`Scenario ${scenarioId} not found.`);
  }
  db.prepare('DELETE FROM test_cases WHERE scenario_id = ?').run(scenarioId);
  return generateAndSaveTestCases({
    scenario: scen.plain_english,
    appUrl: scen.app_url,
    testingType: scen.testing_type,
    priority: scen.priority,
    variations: scen.variations,
  });
}

function buildTestBody(tc: TestCaseDto): string {
  const data = tc.testData || {};
  switch (tc.templateAction) {
    case 'login_valid':
      return `
    await loginPage.goto();
    await loginPage.login(${JSON.stringify(String(data.email || 'alice@cinebook.com'))}, ${JSON.stringify(String(data.password || 'Cinema@123'))});
    await moviePage.list.waitForView('movies');
    const movieCount = await moviePage.getMovieCount();
    expect(movieCount).toBe(6);`;

    case 'login_invalid':
      return `
    await loginPage.goto();
    await loginPage.login(${JSON.stringify(String(data.email || 'wrong@cinebook.com'))}, ${JSON.stringify(String(data.password || 'badpass'))});
    const errorBanner = await loginPage.getErrorBanner();
    await expect(errorBanner, 'BUG-05: Invalid credentials must show authentication error').toBeVisible();`;

    case 'movie_search':
      return `
    await loginPage.loginAsDefaultUser();
    await moviePage.searchMovies(${JSON.stringify(String(data.query || 'Quantum'))});
    const count = await moviePage.getMovieCount();
    expect(count, 'BUG-06: Movie search must filter results accurately').toBe(${Number(data.expectedCount || 1)});
    const titles = await moviePage.getDisplayedMovieTitles();
    expect(titles).toContain(${JSON.stringify(String(data.expectedTitle || 'Quantum Horizon'))});`;

    case 'movie_genre_filter':
      return `
    await loginPage.loginAsDefaultUser();
    await moviePage.filterByGenre(${JSON.stringify(String(data.genre || 'Animation'))});
    const count = await moviePage.getMovieCount();
    expect(count, 'BUG-06: Genre filter must isolate matching movies').toBe(1);
    await moviePage.openMovieDetails(${Number(data.movieId || 6)});
    const title = await moviePage.getTitle();
    expect(title).toBe(${JSON.stringify(String(data.expectedTitle || 'Skyward Chronicles'))});
    await moviePage.clickBackToMovies();
    await moviePage.list.waitForView('movies');`;

    case 'movie_details':
      return `
    await loginPage.loginAsDefaultUser();
    await moviePage.openMovieDetails(${Number(data.movieId || 1)});
    const title = await moviePage.getTitle();
    expect(title).toBe(${JSON.stringify(String(data.expectedTitle || 'Interstellar Odyssey'))});
    const synopsis = await moviePage.getSynopsis();
    expect(synopsis.length).toBeGreaterThan(20);
    await moviePage.clickSelectShowtime();
    await moviePage.showtimes.waitForView('showtimes');`;

    case 'showtime_soldout_check':
      return `
    await loginPage.loginAsDefaultUser();
    await moviePage.openMovieDetails(${Number(data.movieId || 1)});
    await moviePage.clickSelectShowtime();
    const soldOutBtn = await moviePage.getShowtimeButton(${JSON.stringify(String(data.soldOutShowtimeId || 'ST-103'))});
    await expect(soldOutBtn, 'BUG-08: Sold-out showtime must be disabled').toBeDisabled();
    await moviePage.selectShowtime(${JSON.stringify(String(data.availableShowtimeId || 'ST-101'))});
    await expect(await seatSelectionPage.getSeatGrid()).toBeVisible();`;

    case 'seat_selection_price': {
      const seats = Array.isArray(data.seats) && data.seats.length > 0 ? data.seats.map(String) : ['E7', 'E8'];
      const expectedTotal = String(data.expectedTotal || `$${(seats.length * 14).toFixed(2)}`);
      return `
    await loginPage.loginAsDefaultUser();
    await moviePage.openMovieDetails(${Number(data.movieId || 1)});
    await moviePage.clickSelectShowtime();
    await moviePage.selectShowtime(${JSON.stringify(String(data.showtimeId || 'ST-101'))});
    const initial = await seatSelectionPage.getSeatCounts();
    expect(initial.totalSeats).toBe(100);
    expect(initial.booked).toBe(14);
    expect(initial.available).toBe(86);
    await seatSelectionPage.selectSeats(${JSON.stringify(seats)});
    const updated = await seatSelectionPage.getSeatCounts();
    expect(updated.selected).toBe(${seats.length});
    expect(updated.available).toBe(${86 - seats.length});
    const totalPrice = await seatSelectionPage.getTotalPriceText();
    expect(totalPrice, 'BUG-02: Total price must equal ticket count x unit price').toBe(${JSON.stringify(expectedTotal)});`;
    }

    case 'seat_booked_blocked':
      return `
    await loginPage.loginAsDefaultUser();
    await moviePage.openMovieDetails(1);
    await moviePage.clickSelectShowtime();
    await moviePage.selectShowtime(${JSON.stringify(String(data.showtimeId || 'ST-101'))});
    const bookedSeat = await seatSelectionPage.getSeatLocator(${JSON.stringify(String(data.bookedSeat || 'A1'))});
    await expect(bookedSeat, 'BUG-01: Pre-booked seat must be disabled').toBeDisabled();
    await expect(bookedSeat).toHaveAttribute('data-status', 'booked');`;

    case 'seat_limit_exceeded': {
      const seats =
        Array.isArray(data.seats) && data.seats.length > 0
          ? data.seats.map(String)
          : ['C1', 'C2', 'C3', 'D1', 'D2', 'D3', 'D4'];
      return `
    await loginPage.loginAsDefaultUser();
    await moviePage.openMovieDetails(1);
    await moviePage.clickSelectShowtime();
    await moviePage.selectShowtime(${JSON.stringify(String(data.showtimeId || 'ST-101'))});
    await seatSelectionPage.selectSeats(${JSON.stringify(seats)});
    const seatErr = await seatSelectionPage.getSeatErrorLocator();
    await expect(seatErr, 'BUG-03: Selecting a 7th seat must trigger max 6 seat error').toBeVisible();
    const counts = await seatSelectionPage.getSeatCounts();
    expect(counts.selected, 'BUG-03: Selected seat count must not exceed 6').toBe(6);`;
    }

    case 'seat_limit_boundary_6': {
      const seats =
        Array.isArray(data.seats) && data.seats.length > 0
          ? data.seats.map(String)
          : ['G1', 'G2', 'G3', 'G4', 'G5', 'G6'];
      return `
    await loginPage.loginAsDefaultUser();
    await moviePage.openMovieDetails(${Number(data.movieId || 2)});
    await moviePage.clickSelectShowtime();
    await moviePage.selectShowtime(${JSON.stringify(String(data.showtimeId || 'ST-201'))});
    await seatSelectionPage.selectSeats(${JSON.stringify(seats)});
    const counts = await seatSelectionPage.getSeatCounts();
    expect(counts.selected).toBe(6);
    const total = await seatSelectionPage.getTotalPriceText();
    expect(total, 'BUG-02: Boundary 6-seat total price must match 6 x $12.00').toBe(${JSON.stringify(String(data.expectedTotal || '$72.00'))});
    await expect(await seatSelectionPage.getProceedButton()).toBeEnabled();`;
    }

    case 'payment_invalid_card': {
      const seats = Array.isArray(data.seats) && data.seats.length > 0 ? data.seats.map(String) : ['E7', 'E8'];
      return `
    await loginPage.loginAsDefaultUser();
    await moviePage.openMovieDetails(1);
    await moviePage.clickSelectShowtime();
    await moviePage.selectShowtime('ST-101');
    await seatSelectionPage.selectSeats(${JSON.stringify(seats)});
    await seatSelectionPage.proceedToPayment();
    await paymentPage.fillPaymentDetails({
      cardHolder: 'Alice Johnson',
      cardNumber: ${JSON.stringify(String(data.cardNumber || '1234'))},
      expiry: '12/28',
      cvv: ${JSON.stringify(String(data.cvv || '9'))},
    });
    await paymentPage.submitPayment();
    const paymentErr = await paymentPage.getPaymentErrorLocator();
    await expect(paymentErr, 'BUG-07: Invalid card details must trigger payment validation error').toBeVisible();`;
    }

    case 'booking_e2e_confirmation':
    default: {
      const seats = Array.isArray(data.seats) && data.seats.length > 0 ? data.seats.map(String) : ['E7', 'E8'];
      const expectedTotal = String(data.expectedTotal || `$${(seats.length * 14).toFixed(2)}`);
      return `
    await loginPage.loginAsDefaultUser();
    await moviePage.openMovieDetails(${Number(data.movieId || 1)});
    await moviePage.clickSelectShowtime();
    await moviePage.selectShowtime(${JSON.stringify(String(data.showtimeId || 'ST-101'))});
    await seatSelectionPage.selectSeats(${JSON.stringify(seats)});
    await seatSelectionPage.proceedToPayment();
    await paymentPage.payWithValidCard('Alice Johnson');
    const banner = await confirmationPage.getConfirmationBanner();
    await expect(banner, 'BUG-04: Booking confirmation banner must be visible').toBeVisible();
    const refLoc = await confirmationPage.getBookingReferenceLocator();
    await expect(refLoc, 'BUG-04: Booking reference CB-* must be displayed').toContainText(/^CB-/);
    const paidTotal = await confirmationPage.getConfirmationTotalText();
    expect(paidTotal, 'BUG-02: Confirmed total paid must match exact seat price').toBe(${JSON.stringify(expectedTotal)});`;
    }
  }
}

function renderSpecSource(moduleName: string, cases: TestCaseDto[]): string {
  const blocks = cases
    .map((tc) => {
      const tagStr = tc.tags.join(' ');
      const stepComments = tc.steps.map((s, idx) => `    // Step ${idx + 1}: ${s}`).join('\n');
      return `
  test(${JSON.stringify(`[${tc.testCode}] ${tc.title} ${tagStr}`.trim())}, async ({
    loginPage,
    moviePage,
    seatSelectionPage,
    paymentPage,
    confirmationPage,
  }) => {
${stepComments}
${buildTestBody(tc)}
  });`;
    })
    .join('\n');

  return `/**
 * Auto-generated Playwright TypeScript Specification
 * Module: ${moduleName}
 * Test Cases: ${cases.map((c) => c.testCode).join(', ')}
 */
import { test, expect } from '../../src/fixtures/testFixture';

test.describe(${JSON.stringify(`AI Generated — ${moduleName} Suite`)}, () => {${blocks}
});
`;
}

export function compileAndValidateSpecs() {
  const db = getDb();
  const cases = listTestCases();
  if (cases.length === 0) {
    throw new Error('No test cases in database. Generate or create at least one test case first.');
  }

  if (!fs.existsSync(PATHS.generatedTestsDir)) {
    fs.mkdirSync(PATHS.generatedTestsDir, { recursive: true });
  }

  // Clean old generated specs before compiling current SQLite test cases
  for (const existing of fs.readdirSync(PATHS.generatedTestsDir)) {
    if (existing.endsWith('.spec.ts')) {
      fs.unlinkSync(path.join(PATHS.generatedTestsDir, existing));
    }
  }

  const grouped = new Map<string, TestCaseDto[]>();
  for (const tc of cases) {
    const arr = grouped.get(tc.module) || [];
    arr.push(tc);
    grouped.set(tc.module, arr);
  }

  const files: Array<{
    module: string;
    fileName: string;
    relPath: string;
    code: string;
    testCases: TestCaseDto[];
    tscValid: boolean;
    dryRunValid: boolean;
    error?: string;
  }> = [];

  for (const [mod, modCases] of grouped.entries()) {
    const fileName = `${mod.toLowerCase()}.generated.spec.ts`;
    const relPath = `tests/generated/${fileName}`;
    const fullPath = path.join(PATHS.generatedTestsDir, fileName);
    const code = renderSpecSource(mod, modCases);
    fs.writeFileSync(fullPath, code, 'utf-8');
    files.push({
      module: mod,
      fileName,
      relPath,
      code,
      testCases: modCases,
      tscValid: false,
      dryRunValid: false,
    });
  }

  let globalTscOk = true;
  let globalTscErr = '';
  try {
    execSync('npx tsc --noEmit', { cwd: PROJECT_ROOT, stdio: 'pipe', encoding: 'utf-8' });
  } catch (err) {
    globalTscOk = false;
    globalTscErr = err instanceof Error ? err.message.slice(0, 400) : String(err);
  }

  let validTests = 0;
  const updateStmt = db.prepare(
    'UPDATE test_cases SET spec_file = ?, tsc_valid = ?, dry_run_valid = ?, updated_at = ? WHERE id = ?'
  );
  const now = new Date().toISOString();

  for (const f of files) {
    f.tscValid = globalTscOk;
    if (!globalTscOk) {
      f.error = globalTscErr;
      try {
        execSync(`npx tsc --noEmit --esModuleInterop --skipLibCheck ${f.relPath}`, {
          cwd: PROJECT_ROOT,
          stdio: 'pipe',
          encoding: 'utf-8',
        });
        f.tscValid = true;
        f.error = undefined;
      } catch (err) {
        f.tscValid = false;
        f.error = err instanceof Error ? err.message.slice(0, 400) : String(err);
      }
    }

    try {
      const out = execSync(`npx playwright test ${f.relPath} --list`, {
        cwd: PROJECT_ROOT,
        stdio: 'pipe',
        encoding: 'utf-8',
      });
      f.dryRunValid = out.includes('Total:') && !out.includes('Total: 0');
    } catch (err) {
      f.dryRunValid = false;
      f.error = err instanceof Error ? err.message.slice(0, 400) : String(err);
    }

    if (f.tscValid && f.dryRunValid) {
      validTests += f.testCases.length;
    }

    for (const tc of f.testCases) {
      updateStmt.run(f.relPath, f.tscValid ? 1 : 0, f.dryRunValid ? 1 : 0, now, tc.id);
    }
  }

  const totalTests = cases.length;
  const generationAccuracy = totalTests > 0 ? Number(((validTests / totalTests) * 100).toFixed(2)) : 0;

  addNotification(
    'Playwright Specs Compiled',
    `Validated ${validTests}/${totalTests} generated tests (${generationAccuracy}% accuracy).`,
    validTests === totalTests ? 'success' : 'warning'
  );

  return {
    totalTests,
    validTests,
    generationAccuracy,
    specs: files.map((f) => ({
      module: f.module,
      fileName: f.fileName,
      relPath: f.relPath,
      testCaseCodes: f.testCases.map((c) => c.testCode),
      tscValid: f.tscValid,
      dryRunValid: f.dryRunValid,
      error: f.error,
      code: f.code,
    })),
  };
}

export function exportTestCasesAsCsv(): string {
  const cases = listTestCases();
  const header = [
    'Test ID',
    'Title',
    'Module',
    'Type',
    'Priority',
    'Preconditions',
    'Steps',
    'Expected Result',
    'Actual Result',
    'Status',
    'Source',
  ];
  const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const rows = cases.map((tc) =>
    [
      tc.testCode,
      tc.title,
      tc.module,
      tc.testType,
      tc.priority,
      tc.preconditions,
      tc.steps.join(' | '),
      tc.expectedResult,
      tc.actualResult,
      tc.status,
      tc.generationSource,
    ]
      .map(escapeCsv)
      .join(',')
  );
  return [header.map(escapeCsv).join(','), ...rows].join('\n');
}
