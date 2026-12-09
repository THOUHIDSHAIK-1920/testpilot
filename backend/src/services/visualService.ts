import fs from 'fs';
import path from 'path';
import pixelmatch from 'pixelmatch';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import { PATHS } from '../config';
import { getDb } from '../db/database';
import { addNotification, getSetting } from '../db/init';

export interface VisualValidateRequest {
  showtimeId?: string;
  seatsToSelect?: string[];
  bugInjection?: boolean;
  updateBaseline?: boolean;
  scenarioName?: string;
}

export interface DomAssertionItem {
  name: string;
  expected: string;
  actual: string;
  passed: boolean;
}

const SHOWTIME_TO_MOVIE: Record<string, { movieId: number; unitPrice: number }> = {
  'ST-101': { movieId: 1, unitPrice: 14 },
  'ST-102': { movieId: 1, unitPrice: 14 },
  'ST-201': { movieId: 2, unitPrice: 12 },
  'ST-202': { movieId: 2, unitPrice: 12 },
  'ST-301': { movieId: 3, unitPrice: 15 },
  'ST-302': { movieId: 3, unitPrice: 15 },
  'ST-401': { movieId: 4, unitPrice: 11 },
  'ST-501': { movieId: 5, unitPrice: 13 },
  'ST-601': { movieId: 6, unitPrice: 10 },
};

export function listVisualResults() {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM visual_comparisons ORDER BY id DESC LIMIT 50')
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: r.id,
    runId: r.run_id,
    showtimeId: r.showtime_id,
    scenarioName: r.scenario_name,
    status: r.status,
    diffPercentage: r.diff_percentage,
    mismatchedPixels: r.mismatched_pixels,
    totalPixels: r.total_pixels,
    baselineScreenshotUrl: r.baseline_screenshot_path,
    currentScreenshotUrl: r.current_screenshot_path,
    diffScreenshotUrl: r.diff_screenshot_path,
    availableCount: r.available_count,
    selectedCount: r.selected_count,
    bookedCount: r.booked_count,
    expectedTotalPrice: r.expected_total_price,
    actualTotalPrice: r.actual_total_price,
    bookedSelectableBlocked: Boolean(r.booked_selectable_blocked),
    domAssertions: JSON.parse(String(r.dom_assertions_json || '[]')) as DomAssertionItem[],
    createdAt: r.created_at,
  }));
}

function normalizePngToDimensions(src: PNG, width: number, height: number): PNG {
  if (src.width === width && src.height === height) return src;
  const out = new PNG({ width, height, fill: true });
  PNG.bitblt(src, out, 0, 0, Math.min(src.width, width), Math.min(src.height, height), 0, 0);
  return out;
}

export async function runVisualSeatValidation(req: VisualValidateRequest) {
  const sutUrl = getSetting('sut_url', 'http://127.0.0.1:3100');
  const showtimeId = req.showtimeId && SHOWTIME_TO_MOVIE[req.showtimeId] ? req.showtimeId : 'ST-101';
  const meta = SHOWTIME_TO_MOVIE[showtimeId];
  const seatsToSelect = Array.isArray(req.seatsToSelect) ? req.seatsToSelect : [];
  const bugInjection = Boolean(req.bugInjection);
  const updateBaseline = Boolean(req.updateBaseline);
  const scenarioName =
    req.scenarioName ||
    (bugInjection
      ? `${showtimeId} Bug-Injection Seat Check`
      : seatsToSelect.length > 0
        ? `${showtimeId} Selected (${seatsToSelect.join(', ')})`
        : `${showtimeId} Baseline 10x10 Grid`);

  // Reset SUT and configure clean vs bug-injection mode
  try {
    await fetch(`${sutUrl}/api/reset`, { method: 'POST' });
    await fetch(`${sutUrl}/api/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ locatorChange: false, bugInjection }),
    });
  } catch (err) {
    throw new Error(
      `Cannot reach Demo SUT at ${sutUrl}. Ensure the SUT server is running. (${err instanceof Error ? err.message : String(err)})`
    );
  }

  const browser = await chromium.launch({ headless: true });
  let currentBuffer: Buffer;
  const assertions: DomAssertionItem[] = [];
  let availableCount = 0;
  let selectedCount = 0;
  let bookedCount = 0;
  let actualTotalPrice = '$0.00';
  let expectedTotalPrice = '$0.00';
  let bookedBlocked = true;

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const page = await context.newPage();

    await page.goto(`${sutUrl}/?locatorChange=false&bugs=${bugInjection}`, { waitUntil: 'domcontentloaded' });
    await page.locator('#login-email').fill('alice@cinebook.com');
    await page.locator('#login-password').fill('Cinema@123');
    await page.locator('#login-submit').click();
    await page.locator('[data-page="movies"]').waitFor({ state: 'visible', timeout: 8000 });

    await page.locator(`#view-movie-${meta.movieId}`).click();
    await page.locator('#select-showtime-btn').click();
    await page.locator(`#select-showtime-${showtimeId}`).click();
    await page.locator('#seat-grid').waitFor({ state: 'visible', timeout: 8000 });

    // Select requested seats (if any)
    for (const label of seatsToSelect) {
      const seatBtn = page.locator(`#seat-${label}`);
      if ((await seatBtn.count()) > 0 && (await seatBtn.isEnabled())) {
        await seatBtn.click();
      }
    }

    // Small settle delay for deterministic screenshot rendering
    await page.waitForTimeout(150);

    // 1. Capture DOM counters and DOM attribute counts
    const uiAvailable = Number((await page.locator('#count-available').textContent()) || '0');
    const uiSelected = Number((await page.locator('#count-selected').textContent()) || '0');
    const uiBooked = Number((await page.locator('#count-booked').textContent()) || '0');
    actualTotalPrice = ((await page.locator('#seat-total-price').textContent()) || '$0.00').trim();

    const domStatuses = await page
      .locator('.seat-btn')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-status') || ''));

    availableCount = domStatuses.filter((s) => s === 'available').length;
    selectedCount = domStatuses.filter((s) => s === 'selected').length;
    bookedCount = domStatuses.filter((s) => s === 'booked').length;

    const expectedAvailable = 86 - seatsToSelect.length;
    const expectedSelected = seatsToSelect.length;
    const expectedBooked = 14;
    expectedTotalPrice = `$${(expectedSelected * meta.unitPrice).toFixed(2)}`;

    assertions.push({
      name: 'Available Seat Count',
      expected: `${expectedAvailable} (UI & DOM match)`,
      actual: `UI=${uiAvailable}, DOM=${availableCount}`,
      passed: uiAvailable === expectedAvailable && availableCount === expectedAvailable,
    });

    assertions.push({
      name: 'Selected Seat Count',
      expected: `${expectedSelected} (UI & DOM match)`,
      actual: `UI=${uiSelected}, DOM=${selectedCount}`,
      passed: uiSelected === expectedSelected && selectedCount === expectedSelected,
    });

    assertions.push({
      name: 'Booked Seat Count',
      expected: `${expectedBooked} (UI & DOM match)`,
      actual: `UI=${uiBooked}, DOM=${bookedCount}`,
      passed: uiBooked === expectedBooked && bookedCount === expectedBooked,
    });

    assertions.push({
      name: 'Total Price Matches Selected Seats',
      expected: expectedTotalPrice,
      actual: actualTotalPrice,
      passed: actualTotalPrice === expectedTotalPrice,
    });

    // 2. Capture screenshot of 10x10 seat grid BEFORE probing booked seat A1 (or include current state)
    const seatGridLoc = page.locator('#seat-grid');
    currentBuffer = await seatGridLoc.screenshot({ animations: 'disabled' });

    // 3. Test booked seat protection (click pre-booked A1 and check if it resists selection)
    const bookedA1 = page.locator('#seat-A1');
    const isDisabled = await bookedA1.isDisabled();
    let statusAfterClick = await bookedA1.getAttribute('data-status');
    if (!isDisabled) {
      await bookedA1.click();
      statusAfterClick = await bookedA1.getAttribute('data-status');
    }
    bookedBlocked = isDisabled && statusAfterClick === 'booked';

    assertions.push({
      name: 'Booked Seats Cannot Be Selected (A1)',
      expected: 'disabled=true & data-status="booked"',
      actual: `disabled=${isDisabled}, data-status="${statusAfterClick}"`,
      passed: bookedBlocked,
    });

    // If bug injection made A1 clickable, capture updated visual state too so screenshot reflects the anomaly
    if (!bookedBlocked) {
      currentBuffer = await seatGridLoc.screenshot({ animations: 'disabled' });
    }
  } finally {
    await browser.close();
  }

  // Persist PNGs and compute real pixelmatch visual diff
  const timestampId = Date.now();
  const baselineFile = path.join(PATHS.visualBaselinesDir, `${showtimeId}-baseline.png`);
  const runDir = path.join(PATHS.visualDir, String(timestampId));
  fs.mkdirSync(runDir, { recursive: true });

  const baselineOutPath = path.join(runDir, 'baseline.png');
  const currentOutPath = path.join(runDir, 'current.png');
  const diffOutPath = path.join(runDir, 'diff.png');

  fs.writeFileSync(currentOutPath, currentBuffer);

  let baselineExisted = fs.existsSync(baselineFile);
  if (!baselineExisted || updateBaseline) {
    fs.writeFileSync(baselineFile, currentBuffer);
    baselineExisted = false;
  }

  const baselineBuffer = fs.readFileSync(baselineFile);
  fs.writeFileSync(baselineOutPath, baselineBuffer);

  const imgA = PNG.sync.read(baselineBuffer);
  const imgB = PNG.sync.read(currentBuffer);
  const width = Math.max(imgA.width, imgB.width);
  const height = Math.max(imgA.height, imgB.height);
  const normA = normalizePngToDimensions(imgA, width, height);
  const normB = normalizePngToDimensions(imgB, width, height);
  const diffPng = new PNG({ width, height });

  const mismatchedPixels = pixelmatch(normA.data, normB.data, diffPng.data, width, height, {
    threshold: 0.12,
    alpha: 0.35,
    diffColor: [244, 63, 94],
  });
  fs.writeFileSync(diffOutPath, PNG.sync.write(diffPng));

  const totalPixels = width * height;
  const diffPercentage = totalPixels > 0 ? Number(((mismatchedPixels / totalPixels) * 100).toFixed(4)) : 0;
  const allDomPassed = assertions.every((a) => a.passed);

  let status = 'Passed';
  if (!baselineExisted) {
    status = allDomPassed ? 'Baseline Created' : 'Failed';
  } else if (!allDomPassed) {
    status = 'Failed';
  } else if (diffPercentage > 1.5) {
    status = 'Visual Drift';
  }

  const baseUrl = `/artifacts/visual/${timestampId}/baseline.png`;
  const currUrl = `/artifacts/visual/${timestampId}/current.png`;
  const diffUrl = `/artifacts/visual/${timestampId}/diff.png`;
  const now = new Date().toISOString();

  const db = getDb();
  const insert = db
    .prepare(
      `INSERT INTO visual_comparisons (
        run_id, showtime_id, scenario_name, status, diff_percentage,
        mismatched_pixels, total_pixels, baseline_screenshot_path,
        current_screenshot_path, diff_screenshot_path, available_count,
        selected_count, booked_count, expected_total_price, actual_total_price,
        booked_selectable_blocked, dom_assertions_json, created_at
      ) VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      showtimeId,
      scenarioName,
      status,
      diffPercentage,
      mismatchedPixels,
      totalPixels,
      baseUrl,
      currUrl,
      diffUrl,
      availableCount,
      selectedCount,
      bookedCount,
      expectedTotalPrice,
      actualTotalPrice,
      bookedBlocked ? 1 : 0,
      JSON.stringify(assertions),
      now
    );

  addNotification(
    `Visual Seat Validation: ${status}`,
    `${showtimeId} pixel diff ${diffPercentage.toFixed(2)}% (${assertions.filter((a) => a.passed).length}/${assertions.length} DOM checks passed).`,
    status === 'Failed' ? 'error' : status === 'Visual Drift' ? 'warning' : 'success'
  );

  return {
    id: Number(insert.lastInsertRowid),
    showtimeId,
    scenarioName,
    status,
    diffPercentage,
    mismatchedPixels,
    totalPixels,
    baselineScreenshotUrl: baseUrl,
    currentScreenshotUrl: currUrl,
    diffScreenshotUrl: diffUrl,
    availableCount,
    selectedCount,
    bookedCount,
    expectedTotalPrice,
    actualTotalPrice,
    bookedSelectableBlocked: bookedBlocked,
    domAssertions: assertions,
    createdAt: now,
  };
}
