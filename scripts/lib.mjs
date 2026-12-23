import { spawn } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PROJECT_ROOT = fileURLToPath(new URL('..', import.meta.url));

export function nodeVersionOk(version = process.versions.node) {
  const [major, minor] = version.split('.').map((part) => Number.parseInt(part, 10) || 0);
  if (major === 20) return minor >= 19;
  if (major === 22) return minor >= 12;
  return major > 22;
}

export function checkNode() {
  if (nodeVersionOk()) return;
  console.error(`Tokscale Workbench needs Node.js 20.19 or newer (or 22.12 and newer).`);
  console.error(`This computer has Node.js ${process.versions.node}.`);
  console.error('Install a current Node.js from https://nodejs.org and run this command again.');
  process.exit(1);
}

/** Run npm with the terminal attached, so install/build progress stays visible. */
export function runNpm(args, { cwd = PROJECT_ROOT } = {}) {
  return new Promise((resolve, reject) => {
    const isWindows = process.platform === 'win32';
    const child = spawn(isWindows ? 'npm.cmd' : 'npm', args, {
      cwd,
      stdio: 'inherit',
      env: process.env,
      shell: isWindows,
    });

    child.on('error', (error) => {
      if (error && error.code === 'ENOENT') {
        reject(new Error('npm was not found. Install Node.js 20.19+ from https://nodejs.org and try again.'));
        return;
      }
      reject(new Error(`Could not start npm: ${error.message}`));
    });

    child.on('close', (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(signal ? `npm ${args.join(' ')} stopped by ${signal}.` : `npm ${args.join(' ')} failed with exit code ${code}.`));
    });
  });
}

function walkNewest(dir, newest = 0) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const entryPath = path.join(dir, entry.name);
    if (entry.isDirectory()) newest = walkNewest(entryPath, newest);
    else if (entry.isFile()) newest = Math.max(newest, statSync(entryPath).mtimeMs);
  }
  return newest;
}

/** True when the dashboard has no build or the build is older than the UI source. */
export function needsBuild() {
  const index = path.join(PROJECT_ROOT, 'dist', 'index.html');
  if (!existsSync(index)) return true;
  const builtAt = statSync(index).mtimeMs;
  let newest = 0;
  for (const file of ['index.html', 'package.json', 'vite.config.ts', 'tsconfig.json', 'tsconfig.node.json']) {
    const filePath = path.join(PROJECT_ROOT, file);
    if (existsSync(filePath)) newest = Math.max(newest, statSync(filePath).mtimeMs);
  }
  for (const dir of ['src', 'public']) {
    const dirPath = path.join(PROJECT_ROOT, dir);
    if (existsSync(dirPath)) newest = Math.max(newest, walkNewest(dirPath));
  }
  return newest > builtAt;
}

/** True when the packages needed to build the web UI are present. */
export function hasUiTooling() {
  const required = ['vite/bin/vite.js', 'typescript/bin/tsc', 'react/package.json'];
  return required.every((entry) => existsSync(path.join(PROJECT_ROOT, 'node_modules', ...entry.split('/'))));
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
