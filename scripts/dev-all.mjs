import { execSync, spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';

const SUT_PORT = process.env.SUT_PORT || '3100';
const BACKEND_PORT = process.env.BACKEND_PORT || '4100';
const AI_PORT = process.env.AI_PORT || '8100';

const children = [];

function startService(command, args, cwd, env, label, useShell = false) {
  const child = spawn(command, args, {
    cwd,
    env: { ...process.env, ...env },
    shell: useShell,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (d) => process.stdout.write(`[${label}] ${d}`));
  child.stderr.on('data', (d) => process.stderr.write(`[${label}] ${d}`));
  children.push(child);
  return child;
}

function cleanup() {
  for (const child of children) {
    try {
      if (isWin && child.pid) {
        execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' });
      } else {
        child.kill('SIGTERM');
      }
    } catch {
      // already exited
    }
  }
}

async function waitForUrl(url, label, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        console.log(`[DevRunner] ${label} ready at ${url}`);
        return true;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  console.warn(`[DevRunner] Warning: ${label} did not respond within ${timeoutMs}ms (${url})`);
  return false;
}

async function main() {
  const venvPy = isWin
    ? path.join(ROOT, 'ai-service', '.venv', 'Scripts', 'python.exe')
    : path.join(ROOT, 'ai-service', '.venv', 'bin', 'python');
  const pythonBin = fs.existsSync(venvPy) ? venvPy : isWin ? 'python' : 'python3';
  const npmCmd = isWin ? 'npm.cmd' : 'npm';

  console.log('====================================================================');
  console.log(' Starting CineTest AI Full-Stack Platform (SUT + ML + Backend + UI)');
  console.log('====================================================================');

  startService(process.execPath, [path.join(ROOT, 'sut', 'server.js')], ROOT, { SUT_PORT }, 'SUT');
  startService(
    pythonBin,
    ['-u', 'main.py'],
    path.join(ROOT, 'ai-service'),
    { AI_PORT, PYTHONUNBUFFERED: '1' },
    'AI-ML'
  );
  startService(
    npmCmd,
    ['--prefix', path.join(ROOT, 'backend'), 'run', 'start'],
    ROOT,
    { BACKEND_PORT, SUT_URL: `http://127.0.0.1:${SUT_PORT}`, AI_SERVICE_URL: `http://127.0.0.1:${AI_PORT}` },
    'BACKEND',
    isWin
  );
  startService(
    npmCmd,
    ['--prefix', path.join(ROOT, 'frontend'), 'run', 'dev'],
    ROOT,
    {},
    'FRONTEND',
    isWin
  );

  await Promise.all([
    waitForUrl(`http://127.0.0.1:${SUT_PORT}/api/health`, 'CineBook Pro SUT'),
    waitForUrl(`http://127.0.0.1:${AI_PORT}/health`, 'FastAPI ML Service'),
    waitForUrl(`http://127.0.0.1:${BACKEND_PORT}/api/health`, 'Platform Backend'),
  ]);

  console.log('\n====================================================================');
  console.log(' Platform Ready!');
  console.log('  -> SaaS Testing Dashboard : http://localhost:5173');
  console.log(`  -> Demo Movie Booking SUT : http://127.0.0.1:${SUT_PORT}`);
  console.log(`  -> Platform REST API      : http://127.0.0.1:${BACKEND_PORT}/api/health`);
  console.log(`  -> Python FastAPI ML      : http://127.0.0.1:${AI_PORT}/health`);
  console.log(' Press Ctrl+C to stop all services.');
  console.log('====================================================================\n');
}

process.on('SIGINT', () => {
  cleanup();
  process.exit(0);
});
process.on('SIGTERM', () => {
  cleanup();
  process.exit(0);
});

main().catch((err) => {
  console.error('[DevRunner] Fatal error:', err);
  cleanup();
  process.exit(1);
});
