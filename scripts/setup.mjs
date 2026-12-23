import { rmSync } from 'node:fs';
import path from 'node:path';
import { hasUiTooling, needsBuild, PROJECT_ROOT, runNpm } from './lib.mjs';
import { getCliInfo, runTokscale } from '../server/tokscale.mjs';

function errorText(error) {
  return error instanceof Error ? error.message : String(error);
}

/** Run the local Tokscale backend once to confirm its native binary starts. */
export async function probeBackend() {
  const cli = getCliInfo();
  if (!cli) return { ok: false, cli: null, error: 'The Tokscale package is not installed.' };
  try {
    await runTokscale(['--version'], { timeoutMs: 30_000 });
    return { ok: true, cli };
  } catch (error) {
    return { ok: false, cli, error: errorText(error) };
  }
}

/** Remove only the Tokscale backend packages so npm fetches a clean copy. */
export function removeBackendPackages() {
  for (const name of ['tokscale', '@tokscale']) {
    rmSync(path.join(PROJECT_ROOT, 'node_modules', name), { recursive: true, force: true });
  }
}

/** Install the newest Tokscale release and the web UI packages. */
export async function installPackages(log = () => {}, reason = '') {
  if (reason) log(reason);
  try {
    await runNpm(['install', '--no-audit', '--no-fund']);
    // Ignore the backend version recorded in the lockfile: ask npm for the
    // latest release without rewriting package.json or package-lock.json.
    await runNpm(['install', 'tokscale@latest', '--no-save', '--package-lock=false', '--no-audit', '--no-fund']);
  } catch (error) {
    throw new Error(`Could not install the latest Tokscale backend and web UI packages. Check your internet connection and run ./install.sh again. (${errorText(error)})`);
  }
}

/**
 * Make sure the Tokscale backend is installed and starts.
 * A missing install gets the latest backend. A broken install is removed and installed again.
 */
export async function ensureBackend({ log = () => {} } = {}) {
  if (!getCliInfo()) {
    await installPackages(log, 'The Tokscale backend is not installed in this project yet. Installing the latest Tokscale backend and web UI packages...');
  }

  let checked = await probeBackend();
  if (checked.ok) return checked.cli;

  log('The Tokscale backend could not start. Removing and reinstalling it...');
  removeBackendPackages();
  await installPackages(log);
  checked = await probeBackend();
  if (checked.ok) return checked.cli;

  throw new Error(`The Tokscale backend could not start. ${checked.error} Check that this computer uses a supported operating system and CPU, then run setup again.`);
}

/** Build the web UI when it is missing, stale, or forced. */
export async function ensureUi({ log = () => {}, forceBuild = false } = {}) {
  if (!forceBuild && !needsBuild()) return false;
  if (!hasUiTooling()) {
    await installPackages(log, 'Web UI build tools are missing. Installing the latest Tokscale backend and web UI packages...');
  }
  log('Building the web UI...');
  try {
    await runNpm(['run', 'build']);
  } catch (error) {
    throw new Error(`The web UI build failed. ${errorText(error)}`);
  }
  return true;
}
