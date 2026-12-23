import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_TASK_DIR =
  process.env.KAAMSETU_TASK_LOG_DIR ??
  'C:/Users/swapn/.gemini/antigravity/brain/2baf5ed5-3021-46a9-be2b-65e50e47001e/.system_generated/tasks';

const watchMode = process.argv.includes('--watch') || process.argv.includes('-w');

function findLatestOtpEntries(limit = 10) {
  if (!fs.existsSync(DEFAULT_TASK_DIR)) {
    return { logFile: null, entries: [] };
  }

  const files = fs
    .readdirSync(DEFAULT_TASK_DIR)
    .filter((f) => /^task-\d+\.log$/.test(f))
    .map((f) => {
      const fullPath = path.join(DEFAULT_TASK_DIR, f);
      return { fullPath, mtimeMs: fs.statSync(fullPath).mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  for (const file of files) {
    const content = fs.readFileSync(file.fullPath, 'utf8');
    const lines = content
      .split(/\r?\n/)
      .filter((line) => line.includes('[MOCK OTP]'));
    if (lines.length > 0) {
      return { logFile: file.fullPath, entries: lines.slice(-limit) };
    }
  }

  return { logFile: files[0]?.fullPath ?? null, entries: [] };
}

function printOnce() {
  const { logFile, entries } = findLatestOtpEntries(10);
  if (!logFile) {
    console.log('No API task log files found yet.');
    return;
  }
  console.log(`Active API OTP Log: ${logFile}`);
  if (entries.length === 0) {
    console.log('No [MOCK OTP] codes logged yet. Request an OTP on /login or /register.');
    return;
  }
  console.log('--- Latest Mock OTP Codes ---');
  for (const line of entries) {
    console.log(line);
  }
}

printOnce();

if (watchMode) {
  console.log('\nWatching for new OTP codes (Ctrl+C to stop)...');
  let lastSnapshot = '';
  setInterval(() => {
    const { entries } = findLatestOtpEntries(10);
    const snapshot = entries.join('\n');
    if (snapshot !== lastSnapshot && entries.length > 0) {
      if (lastSnapshot !== '') {
        const latest = entries[entries.length - 1];
        console.log(`[NEW] ${latest}`);
      }
      lastSnapshot = snapshot;
    }
  }, 1000);
}
