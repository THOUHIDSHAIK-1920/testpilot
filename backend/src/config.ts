import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

export const BACKEND_ROOT = path.resolve(__dirname, '..');
export const PROJECT_ROOT = path.resolve(BACKEND_ROOT, '..');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });

export const PATHS = {
  dbPath: process.env.FRAMEWORK_DB_PATH || path.join(BACKEND_ROOT, 'data', 'framework.db'),
  artifactsDir: path.join(BACKEND_ROOT, 'data', 'artifacts'),
  visualDir: path.join(BACKEND_ROOT, 'data', 'artifacts', 'visual'),
  visualBaselinesDir: path.join(BACKEND_ROOT, 'data', 'visual-baselines'),
  reportsDir: path.join(PROJECT_ROOT, 'reports'),
  generatedTestsDir: path.join(PROJECT_ROOT, 'tests', 'generated'),
  manualTestsDir: path.join(PROJECT_ROOT, 'tests', 'manual'),
  resultsJson: path.join(PROJECT_ROOT, 'reports', 'results.json'),
  healingJson: path.join(PROJECT_ROOT, 'reports', 'healing.json'),
  domSnapshotsJson: path.join(PROJECT_ROOT, 'reports', 'dom-snapshots.json'),
  testResultsDir: path.join(PROJECT_ROOT, 'test-results'),
};

export function ensureDirs(): void {
  for (const dir of [
    path.dirname(PATHS.dbPath),
    PATHS.artifactsDir,
    PATHS.visualDir,
    PATHS.visualBaselinesDir,
    PATHS.reportsDir,
    PATHS.generatedTestsDir,
  ]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

export const ENV_DEFAULTS = {
  port: Number(process.env.BACKEND_PORT || process.env.PORT || 4100),
  sutUrl: process.env.SUT_URL || 'http://127.0.0.1:3100',
  aiServiceUrl: process.env.AI_SERVICE_URL || 'http://127.0.0.1:8100',
  llmProvider: (process.env.LLM_PROVIDER || 'fallback').toLowerCase(),
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  healingThreshold: Number(process.env.HEALING_THRESHOLD || 0.42),
  corsOrigin: process.env.CORS_ORIGIN || '*',
};
