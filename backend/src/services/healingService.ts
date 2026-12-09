import fs from 'fs';
import { chromium } from 'playwright';
import { PATHS } from '../config';
import { getDb } from '../db/database';
import { addNotification, getSetting } from '../db/init';

export interface HealingProbeRequest {
  pageName: string;
  logicalName?: string;
  originalLocator: string;
  threshold?: number;
  clustering?: 'agglomerative' | 'kmeans';
  sutUrl?: string;
  snapshot?: Record<string, unknown>;
  candidates?: Array<Record<string, unknown>>;
}

interface BaselineTargetSpec {
  pageName: string;
  logicalName: string;
  originalLocator: string;
  snapshot: {
    tag: string;
    id: string;
    classes: string[];
    text: string;
    attributes: Record<string, string>;
    parentPath: string;
    siblings: string[];
    selector: string;
  };
}

const BASELINE_SPECS: Record<string, BaselineTargetSpec> = {
  Payment: {
    pageName: 'Payment',
    logicalName: 'payNowBtn',
    originalLocator: '#pay-btn',
    snapshot: {
      tag: 'button',
      id: 'pay-btn',
      classes: ['pay-now-btn'],
      text: 'Pay Now',
      attributes: {
        'data-testid': 'pay-btn',
        type: 'submit',
        'aria-label': 'Pay Now',
      },
      parentPath: 'div > main > section > form',
      siblings: ['div:Cardholder Name', 'div:Card Number', 'div:Expiry (MM/YY)'],
      selector: '#pay-btn',
    },
  },
  Login: {
    pageName: 'Login',
    logicalName: 'submitButton',
    originalLocator: '#login-submit',
    snapshot: {
      tag: 'button',
      id: 'login-submit',
      classes: ['login-submit-btn'],
      text: 'Sign In',
      attributes: {
        'data-testid': 'login-submit',
        type: 'submit',
        'aria-label': 'Sign In',
      },
      parentPath: 'div > main > section > form',
      siblings: ['div:Email Address', 'div:Password', 'button:Quick Fill Demo Credentials'],
      selector: '#login-submit',
    },
  },
  SeatMap: {
    pageName: 'SeatMap',
    logicalName: 'proceedToPaymentBtn',
    originalLocator: '#proceed-to-payment-btn',
    snapshot: {
      tag: 'button',
      id: 'proceed-to-payment-btn',
      classes: ['proceed-payment-btn'],
      text: 'Proceed to Payment',
      attributes: {
        'data-testid': 'proceed-to-payment-btn',
        type: 'button',
        'aria-label': 'Proceed to Payment',
      },
      parentPath: 'div > main > section > div > div',
      siblings: ['div:Booking Summary'],
      selector: '#proceed-to-payment-btn',
    },
  },
  SeatE7: {
    pageName: 'SeatMap',
    logicalName: 'seat_E7',
    originalLocator: '#seat-E7',
    snapshot: {
      tag: 'button',
      id: 'seat-E7',
      classes: ['seat-btn', 'seat-available'],
      text: 'E7',
      attributes: {
        'data-testid': 'seat-E7',
        'data-seat': 'E7',
        'data-status': 'available',
        type: 'button',
        'aria-label': 'Seat E7 available',
      },
      parentPath: 'div > main > section > div > div > div',
      siblings: ['button:E6', 'button:E8'],
      selector: '#seat-E7',
    },
  },
};

export function listHealingHistory() {
  const db = getDb();
  const events = db
    .prepare('SELECT * FROM healing_events ORDER BY id DESC LIMIT 200')
    .all() as Array<{
    id: number;
    run_id: number | null;
    test_result_id: number | null;
    test_title: string;
    page_name: string;
    logical_name: string;
    original_locator: string;
    replacement_locator: string | null;
    similarity_score: number;
    threshold_used: number;
    status: string;
    method: string;
    cluster_id: number;
    candidates_json: string;
    created_at: string;
  }>;

  const parsed = events.map((e) => ({
    id: e.id,
    runId: e.run_id,
    testResultId: e.test_result_id,
    testTitle: e.test_title,
    pageName: e.page_name,
    logicalName: e.logical_name,
    originalLocator: e.original_locator,
    replacementLocator: e.replacement_locator,
    similarityScore: e.similarity_score,
    thresholdUsed: e.threshold_used,
    status: e.status,
    method: e.method,
    clusterId: e.cluster_id,
    candidates: JSON.parse(e.candidates_json || '[]'),
    createdAt: e.created_at,
  }));

  const total = parsed.length;
  const healed = parsed.filter((e) => e.status === 'Healed successfully').length;
  const rejected = total - healed;
  const successRate = total > 0 ? Number(((healed / total) * 100).toFixed(2)) : 0;
  const avgScore =
    total > 0 ? Number((parsed.reduce((acc, e) => acc + e.similarityScore, 0) / total).toFixed(4)) : 0;

  return {
    summary: {
      total,
      healed,
      rejected,
      successRate,
      avgScore,
    },
    events: parsed,
  };
}

async function extractLiveSutCandidates(sutUrl: string, targetView: string) {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    await page.goto(`${sutUrl}/?locatorChange=true`, { waitUntil: 'domcontentloaded' });
    await page.locator('[data-page="login"]').waitFor({ state: 'visible', timeout: 8000 });

    if (targetView !== 'Login') {
      // Sign in cleanly via stable input attributes/roles
      await page.locator('input[name="email"]').fill('alice@cinebook.com');
      await page.locator('input[name="password"]').fill('Cinema@123');
      await page.locator('button[type="submit"]').click();
      await page.locator('[data-page="movies"]').waitFor({ state: 'visible', timeout: 8000 });
    }

    if (targetView === 'SeatMap' || targetView === 'SeatE7' || targetView === 'Payment') {
      await page.locator('[data-movie-id="1"] button').first().click();
      await page.locator('[data-page="movie-details"]').waitFor({ state: 'visible', timeout: 8000 });
      await page.locator('button:has-text("Select Showtime")').click();
      await page.locator('[data-page="showtimes"]').waitFor({ state: 'visible', timeout: 8000 });
      await page.locator('[data-showtime-id="ST-101"]').click();
      await page.locator('[data-page="seats"]').waitFor({ state: 'visible', timeout: 8000 });
    }

    if (targetView === 'Payment') {
      await page.locator('button[data-seat="E7"]').click();
      await page.locator('button[data-seat="E8"]').click();
      await page.locator('button:has-text("Proceed to Payment")').click();
      await page.locator('[data-page="payment"]').waitFor({ state: 'visible', timeout: 8000 });
    }

    const candidates = await page.evaluate(() => {
      const selectorQuery =
        'button, input, select, textarea, a, form, h1, h2, h3, p, strong, article, [role="alert"], [role="status"], [role="grid"], [data-testid], [id]';
      const nodes = Array.from(document.querySelectorAll(selectorQuery));
      const seen = new Set<Element>();
      const out: Array<Record<string, unknown>> = [];

      for (const el of nodes) {
        if (seen.has(el)) continue;
        seen.add(el);
        const tag = el.tagName.toLowerCase();
        if (['html', 'body', 'head', 'script', 'main'].includes(tag)) continue;

        const attrs: Record<string, string> = {};
        for (const attr of Array.from(el.attributes)) {
          if (attr.name !== 'class' && attr.name !== 'id' && attr.name !== 'style') {
            attrs[attr.name] = attr.value;
          }
        }

        const pathParts: string[] = [];
        let curr: Element | null = el.parentElement;
        while (curr && curr.tagName.toLowerCase() !== 'html') {
          pathParts.unshift(curr.tagName.toLowerCase());
          curr = curr.parentElement;
        }

        const siblings: string[] = [];
        if (el.parentElement) {
          for (const child of Array.from(el.parentElement.children)) {
            if (child !== el) {
              const sibText = (child.textContent || '').trim().slice(0, 30);
              siblings.push(`${child.tagName.toLowerCase()}:${sibText}`);
            }
          }
        }

        let uniqueSelector = '';
        if (el.id) {
          uniqueSelector = `#${CSS.escape(el.id)}`;
        } else if (el.getAttribute('data-testid')) {
          uniqueSelector = `[data-testid="${el.getAttribute('data-testid')}"]`;
        } else if (el.getAttribute('data-seat')) {
          uniqueSelector = `button[data-seat="${el.getAttribute('data-seat')}"]`;
        } else if (el.getAttribute('aria-label')) {
          uniqueSelector = `${tag}[aria-label="${el.getAttribute('aria-label')}"]`;
        } else {
          const cls = Array.from(el.classList).filter(Boolean).slice(0, 2).map((c) => `.${CSS.escape(c)}`).join('');
          uniqueSelector = cls ? `${tag}${cls}` : tag;
        }

        out.push({
          tag,
          id: el.id || '',
          classes: Array.from(el.classList),
          text: (el.textContent || '').trim().slice(0, 120),
          attributes: attrs,
          parentPath: pathParts.join(' > '),
          siblings: siblings.slice(0, 6),
          selector: uniqueSelector,
        });
      }
      return out;
    });

    return candidates;
  } finally {
    await browser.close();
  }
}

export async function analyzeAndProbeLocator(req: HealingProbeRequest) {
  const aiServiceUrl = getSetting('ai_service_url', 'http://127.0.0.1:8100');
  const sutUrl = req.sutUrl || getSetting('sut_url', 'http://127.0.0.1:3100');
  const threshold = Number(req.threshold ?? getSetting('healing_threshold', '0.42'));
  const clustering = req.clustering || (getSetting('clustering_algo', 'agglomerative') as 'agglomerative' | 'kmeans');

  // Resolve baseline snapshot from stored snapshots or known baseline spec
  let snapshot = req.snapshot;
  const targetKey = req.originalLocator === '#seat-E7' ? 'SeatE7' : req.pageName;
  const fallbackSpec = BASELINE_SPECS[targetKey] || BASELINE_SPECS.Payment;

  if (!snapshot) {
    if (fs.existsSync(PATHS.domSnapshotsJson)) {
      try {
        const store = JSON.parse(fs.readFileSync(PATHS.domSnapshotsJson, 'utf-8')) as Record<string, Record<string, unknown>>;
        const matchingKey = Object.keys(store).find((k) => store[k]?.selector === req.originalLocator);
        if (matchingKey) {
          snapshot = store[matchingKey];
        }
      } catch {
        // fallback below
      }
    }
    if (!snapshot) {
      snapshot = {
        ...fallbackSpec.snapshot,
        selector: req.originalLocator,
      };
    }
  }

  const candidates =
    req.candidates && req.candidates.length > 0
      ? req.candidates
      : await extractLiveSutCandidates(sutUrl, targetKey);

  // Send to Python FastAPI scikit-learn /heal microservice
  let mlRes: Response;
  try {
    mlRes = await fetch(`${aiServiceUrl}/heal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        oldLocator: req.originalLocator,
        snapshot,
        candidates,
        threshold,
        clustering,
      }),
    });
  } catch (err) {
    throw new Error(
      `Python ML Service at ${aiServiceUrl} is unreachable. Start ai-service before running locator healing. (${err instanceof Error ? err.message : String(err)})`
    );
  }

  if (!mlRes.ok) {
    throw new Error(`Python ML Service /heal failed (${mlRes.status}): ${await mlRes.text()}`);
  }

  const mlData = (await mlRes.json()) as {
    oldLocator: string;
    healed: boolean;
    bestSelector: string | null;
    score: number;
    clusterId: number;
    method: string;
    topCandidates: Array<Record<string, unknown>>;
  };

  const status = mlData.healed && mlData.bestSelector ? 'Healed successfully' : 'Below threshold - Not healed';
  const now = new Date().toISOString();
  const db = getDb();

  const insert = db
    .prepare(
      `INSERT INTO healing_events (
        run_id, test_result_id, test_title, page_name, logical_name,
        original_locator, replacement_locator, similarity_score, threshold_used,
        status, method, cluster_id, candidates_json, created_at
      ) VALUES (NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      `Live Probe: ${req.pageName}`,
      req.pageName,
      req.logicalName || fallbackSpec.logicalName,
      req.originalLocator,
      mlData.bestSelector,
      mlData.score,
      threshold,
      status,
      mlData.method,
      mlData.clusterId,
      JSON.stringify(mlData.topCandidates || []),
      now
    );

  addNotification(
    mlData.healed ? 'Locator Healed by ML' : 'Locator Healing Rejected',
    mlData.healed
      ? `${req.originalLocator} -> ${mlData.bestSelector} (score ${(mlData.score * 100).toFixed(1)}%)`
      : `${req.originalLocator} scored ${(mlData.score * 100).toFixed(1)}% (< ${(threshold * 100).toFixed(0)}% threshold); reported failure.`,
    mlData.healed ? 'success' : 'warning'
  );

  return {
    id: Number(insert.lastInsertRowid),
    pageName: req.pageName,
    originalLocator: req.originalLocator,
    replacementLocator: mlData.bestSelector,
    similarityScore: mlData.score,
    thresholdUsed: threshold,
    healed: mlData.healed,
    status,
    method: mlData.method,
    clusterId: mlData.clusterId,
    totalCandidatesInspected: candidates.length,
    topCandidates: mlData.topCandidates || [],
    createdAt: now,
  };
}
