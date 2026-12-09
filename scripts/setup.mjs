import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const AI_DIR = path.join(ROOT, 'ai-service');
const VENV_DIR = path.join(AI_DIR, '.venv');
const isWin = process.platform === 'win32';
const VENV_PYTHON = isWin
  ? path.join(VENV_DIR, 'Scripts', 'python.exe')
  : path.join(VENV_DIR, 'bin', 'python');

function run(cmd, cwd = ROOT) {
  console.log(`\n> [${path.basename(cwd)}] ${cmd}`);
  execSync(cmd, { cwd, stdio: 'inherit' });
}

console.log('=== Setting up CineTest AI — Movie Ticket Booking Testing Platform ===');

// 1. Install sub-project Node dependencies
run('npm install', ROOT);
run('npm install', path.join(ROOT, 'backend'));
run('npm install', path.join(ROOT, 'sut', 'client'));
run('npm install', path.join(ROOT, 'frontend'));

// 2. Build React SUT & initialize SQLite database
run('npm run build', path.join(ROOT, 'sut', 'client'));
run('npm run db:init', path.join(ROOT, 'backend'));

// 3. Create Python virtualenv & install FastAPI + scikit-learn dependencies
if (!fs.existsSync(VENV_PYTHON)) {
  const pyCmd = isWin ? 'python' : 'python3';
  run(`${pyCmd} -m venv "${VENV_DIR}"`, AI_DIR);
}
run(`"${VENV_PYTHON}" -m pip install --upgrade pip`, AI_DIR);
run(`"${VENV_PYTHON}" -m pip install -r requirements.txt`, AI_DIR);

// 4. Install Playwright Chromium binary
run('npx playwright install chromium', ROOT);

console.log('\n=== Setup Complete! Run `npm run dev` to start all 4 services. ===');
