import { ENV_DEFAULTS } from '../config';
import { getDb } from './database';

export function initDatabase(): void {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'QA Lead',
      avatar_initials TEXT NOT NULL DEFAULT 'QA',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS test_scenarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      plain_english TEXT NOT NULL,
      app_url TEXT NOT NULL,
      testing_type TEXT NOT NULL,
      priority TEXT NOT NULL,
      variations INTEGER NOT NULL DEFAULT 3,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS test_cases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      test_code TEXT UNIQUE NOT NULL,
      scenario_id INTEGER,
      title TEXT NOT NULL,
      module TEXT NOT NULL,
      test_type TEXT NOT NULL,
      priority TEXT NOT NULL,
      preconditions TEXT NOT NULL,
      steps_json TEXT NOT NULL,
      test_data_json TEXT NOT NULL,
      expected_result TEXT NOT NULL,
      actual_result TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Not Run',
      generation_source TEXT NOT NULL DEFAULT 'Rule-Based Fallback',
      tags_json TEXT NOT NULL DEFAULT '["@regression"]',
      template_action TEXT NOT NULL DEFAULT 'custom_scenario',
      spec_file TEXT DEFAULT '',
      tsc_valid INTEGER DEFAULT NULL,
      dry_run_valid INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (scenario_id) REFERENCES test_scenarios(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS test_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_code TEXT UNIQUE NOT NULL,
      environment TEXT NOT NULL,
      suite_mode TEXT NOT NULL,
      workers INTEGER NOT NULL DEFAULT 4,
      retries INTEGER NOT NULL DEFAULT 0,
      locator_change INTEGER NOT NULL DEFAULT 0,
      bug_injection INTEGER NOT NULL DEFAULT 0,
      healing_enabled INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'queued',
      total_tests INTEGER NOT NULL DEFAULT 0,
      passed_tests INTEGER NOT NULL DEFAULT 0,
      failed_tests INTEGER NOT NULL DEFAULT 0,
      skipped_tests INTEGER NOT NULL DEFAULT 0,
      flaky_tests INTEGER NOT NULL DEFAULT 0,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      stdout_log TEXT DEFAULT '',
      error_message TEXT DEFAULT '',
      started_at TEXT NOT NULL,
      completed_at TEXT DEFAULT NULL,
      triggered_by INTEGER,
      FOREIGN KEY (triggered_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS test_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id INTEGER NOT NULL,
      test_case_id INTEGER,
      test_code TEXT DEFAULT '',
      test_title TEXT NOT NULL,
      file_path TEXT NOT NULL,
      suite_type TEXT NOT NULL,
      module TEXT NOT NULL,
      tags_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      retries INTEGER NOT NULL DEFAULT 0,
      flaky INTEGER NOT NULL DEFAULT 0,
      error_message TEXT DEFAULT '',
      stack_trace TEXT DEFAULT '',
      screenshot_path TEXT DEFAULT '',
      trace_path TEXT DEFAULT '',
      detected_bug_id TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (run_id) REFERENCES test_runs(id) ON DELETE CASCADE,
      FOREIGN KEY (test_case_id) REFERENCES test_cases(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS healing_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id INTEGER,
      test_result_id INTEGER,
      test_title TEXT NOT NULL,
      page_name TEXT NOT NULL,
      logical_name TEXT NOT NULL,
      original_locator TEXT NOT NULL,
      replacement_locator TEXT,
      similarity_score REAL NOT NULL DEFAULT 0,
      threshold_used REAL NOT NULL DEFAULT 0.42,
      status TEXT NOT NULL,
      method TEXT NOT NULL DEFAULT 'tfidf-cosine+agglomerative',
      cluster_id INTEGER DEFAULT -1,
      candidates_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      FOREIGN KEY (run_id) REFERENCES test_runs(id) ON DELETE CASCADE,
      FOREIGN KEY (test_result_id) REFERENCES test_results(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS failure_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id INTEGER NOT NULL,
      test_result_id INTEGER NOT NULL,
      console_logs_json TEXT NOT NULL DEFAULT '[]',
      network_logs_json TEXT NOT NULL DEFAULT '[]',
      dom_diff_json TEXT DEFAULT '',
      error_message TEXT DEFAULT '',
      stack_trace TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (run_id) REFERENCES test_runs(id) ON DELETE CASCADE,
      FOREIGN KEY (test_result_id) REFERENCES test_results(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS root_cause_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id INTEGER,
      test_result_id INTEGER,
      failed_test_id TEXT NOT NULL,
      test_title TEXT NOT NULL,
      module TEXT NOT NULL,
      failure_category TEXT NOT NULL,
      error_description TEXT NOT NULL,
      probable_root_cause TEXT NOT NULL,
      suggested_fix TEXT NOT NULL,
      severity TEXT NOT NULL,
      confidence REAL NOT NULL DEFAULT 0.85,
      linked_bug_id TEXT DEFAULT '',
      related_log_json TEXT NOT NULL DEFAULT '{}',
      analysis_source TEXT NOT NULL DEFAULT 'Deterministic Fallback',
      created_at TEXT NOT NULL,
      FOREIGN KEY (run_id) REFERENCES test_runs(id) ON DELETE CASCADE,
      FOREIGN KEY (test_result_id) REFERENCES test_results(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS visual_comparisons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id INTEGER,
      showtime_id TEXT NOT NULL,
      scenario_name TEXT NOT NULL,
      status TEXT NOT NULL,
      diff_percentage REAL NOT NULL DEFAULT 0,
      mismatched_pixels INTEGER NOT NULL DEFAULT 0,
      total_pixels INTEGER NOT NULL DEFAULT 0,
      baseline_screenshot_path TEXT DEFAULT '',
      current_screenshot_path TEXT DEFAULT '',
      diff_screenshot_path TEXT DEFAULT '',
      available_count INTEGER NOT NULL DEFAULT 0,
      selected_count INTEGER NOT NULL DEFAULT 0,
      booked_count INTEGER NOT NULL DEFAULT 0,
      expected_total_price TEXT DEFAULT '$0.00',
      actual_total_price TEXT DEFAULT '$0.00',
      booked_selectable_blocked INTEGER NOT NULL DEFAULT 1,
      dom_assertions_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      FOREIGN KEY (run_id) REFERENCES test_runs(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info',
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_test_cases_scenario ON test_cases(scenario_id);
    CREATE INDEX IF NOT EXISTS idx_test_results_run ON test_results(run_id);
    CREATE INDEX IF NOT EXISTS idx_healing_events_run ON healing_events(run_id);
    CREATE INDEX IF NOT EXISTS idx_failure_logs_result ON failure_logs(test_result_id);
    CREATE INDEX IF NOT EXISTS idx_rca_run ON root_cause_reports(run_id);
  `);

  const now = new Date().toISOString();

  // Ensure default QA Lead user exists
  const userExists = db.prepare('SELECT id FROM users LIMIT 1').get();
  if (!userExists) {
    db.prepare(
      'INSERT INTO users (email, name, role, avatar_initials, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run('qa.architect@cinetest.ai', 'QA Architect', 'Principal Automation Engineer', 'QA', now);
  }

  // Ensure default framework settings exist
  const defaultSettings: Record<string, string> = {
    llm_provider: ENV_DEFAULTS.llmProvider === 'mock' ? 'fallback' : ENV_DEFAULTS.llmProvider,
    gemini_model: ENV_DEFAULTS.geminiModel,
    openai_model: ENV_DEFAULTS.openaiModel,
    healing_threshold: String(ENV_DEFAULTS.healingThreshold),
    healing_enabled: 'true',
    clustering_algo: 'agglomerative',
    pw_workers: '4',
    pw_retries: '0',
    sut_url: ENV_DEFAULTS.sutUrl,
    ai_service_url: ENV_DEFAULTS.aiServiceUrl,
    environment_name: 'Local Demo SUT (Normal)',
  };

  const upsertSetting = db.prepare(
    'INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)'
  );
  for (const [key, value] of Object.entries(defaultSettings)) {
    upsertSetting.run(key, value, now);
  }
}

export function getSetting(key: string, fallback = ''): string {
  const db = getDb();
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value?: string } | undefined;
  return row?.value ?? fallback;
}

export function setSetting(key: string, value: string): void {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
  ).run(key, value, now);
}

export function addNotification(
  title: string,
  message: string,
  type: 'info' | 'success' | 'warning' | 'error' = 'info'
): void {
  const db = getDb();
  db.prepare('INSERT INTO notifications (title, message, type, read, created_at) VALUES (?, ?, ?, 0, ?)').run(
    title,
    message,
    type,
    new Date().toISOString()
  );
}

if (require.main === module) {
  initDatabase();
  console.log('[DB] SQLite framework database initialized successfully.');
}
