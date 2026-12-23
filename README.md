# Tokscale Workbench

A private, local dashboard for [Tokscale](https://github.com/junhoyeo/tokscale). One command installs the Tokscale backend (the CLI and its native core) and the web UI, reads this computer's AI coding session logs, and opens the dashboard with your real usage. No manual JSON exports are needed.

![Tokscale Workbench after a local scan](files/screenshots/live-overview.png)

The screenshot above uses test logs on a test computer. Your dashboard shows the usage found on your own machine.

## Quick start

### Requirements

- **Node.js 20.19 or newer** (or 22.12 and newer). The installer for your OS includes `npm`. Get it from [nodejs.org](https://nodejs.org/).
- macOS, Linux or Windows. Tokscale ships prebuilt binaries for common systems; see the [Tokscale README](https://github.com/junhoyeo/tokscale#supported-platforms) for the full list.
- Internet access for the first install. Tokscale may also fetch pricing data while it builds reports.

### macOS and Linux

```sh
./start.sh
```

`start.sh` installs the Tokscale backend and web UI the first time it runs. It then checks the backend, scans this PC, starts a local web server, and opens `http://localhost:4173` in your browser. Later starts skip the install when the backend and web UI are ready.

If the files are not executable, run `sh start.sh` or `chmod +x install.sh start.sh`.

### Windows

Double-click **`start.cmd`**, or run this in PowerShell:

```powershell
.\start.ps1
```

If PowerShell blocks local scripts, run `Set-ExecutionPolicy -Scope Process Bypass` in that window first, or use `start.cmd` instead.

### Any platform with npm

```sh
npm start
```

### Install only

- macOS / Linux: `./install.sh`
- Windows: `install.cmd` or `.\install.ps1`
- npm: `npm run setup`

### Install and start in one step

- macOS / Linux: `./install.sh --launch`
- Windows: `install.cmd --launch` or `.\install.ps1 -Launch`
- npm: `npm run setup -- --launch`

## What happens when you start it

1. **Install and check:** It installs the latest Tokscale backend (`tokscale@latest`: the official CLI and its native Rust core) and the web UI packages inside this folder (`node_modules`). It then runs the backend once to check that it starts. If the backend is missing or broken, the launcher removes it and installs the latest release again. It builds the web UI if the build is missing or old. No admin rights or global install are needed.
2. **Scan:** It runs these Tokscale reports against the session logs on this computer:
   - `tokscale graph --no-spinner`
   - `tokscale models --json --no-spinner`
   - `tokscale monthly --json --no-spinner`
   - `tokscale hourly --json --no-spinner`
   - `tokscale sessions --json --no-spinner`
3. **Save:** Each successful report is written to `data/` as `graph.json`, `models.json`, `monthly.json`, `hourly.json` and `sessions.json`. You can inspect these files. They are ignored by git.
4. **Serve:** A small local web server starts on `http://localhost:4173`. By default it listens on `127.0.0.1`, so other devices cannot connect.
5. **Show:** The dashboard loads `/api/data` automatically. No file picker or drag-and-drop is needed.
6. **Refresh:** Click **Rescan this PC** in the top bar, sidebar, Data & import dialog, or empty screen. The server reruns Tokscale, rewrites the report files, and the views update in place.

Your reports stay on this computer. Workbench has no accounts, analytics or uploads.

## What gets installed

- **Tokscale backend:** the official `tokscale` CLI and its native core (`@tokscale/cli` plus the binary for this OS and CPU). It reads local agent logs and calculates usage and cost.
- **Local API server:** `server/` in this folder. It runs the backend reports, writes `data/`, and serves `/api/data` and `/api/refresh`. It uses only Node.js built-ins.
- **Web UI:** the React dashboard built to `dist/`.

When Workbench installs or repairs the backend, it asks npm for the latest Tokscale release (`tokscale@latest`). The web UI packages use the versions recorded in `package-lock.json` so builds stay repeatable. Later starts reuse the installed backend without asking npm for updates. Run `./install.sh` (`install.cmd` on Windows) to update the backend to the latest release.

Tokscale has no separate local backend package. Its public leaderboard backend is part of a Next.js social app that needs PostgreSQL and GitHub sign-in. Workbench does not install that service; it keeps your reports on this computer.

## What Tokscale reads

Tokscale finds local session logs from tools that are installed on your computer. Supported clients include Claude Code, Codex, OpenCode, Gemini CLI, Cursor and many others. The full list and log locations are in the [Tokscale README](https://github.com/junhoyeo/tokscale#supported-tools).

You do not need to configure every tool. If you have used a supported coding agent on this PC, start the Workbench and it will scan for it.

## Using existing JSON exports

You can also point the launcher at a folder of JSON reports you already have:

```sh
./start.sh --no-scan --data-dir ./my-exports
```

With `--no-scan`, Workbench does not run Tokscale. It reads every recognized JSON report in that folder, using the newest file for each report type. You can put `graph.json`, `models.json`, `monthly.json`, `hourly.json` and `sessions.json` there, or any files with those Tokscale report shapes. Other JSON files are skipped with a warning.

Without `--no-scan`, the same folder is used for fresh Tokscale output. The default folder is `./data`.

Manual import inside the dashboard still works. Open **Import** or **Import JSON files instead**, then drop files in. A manual file replaces the matching report type for this browser session. The next **Rescan this PC** returns to the PC data.

## Options

```sh
./start.sh --help                   # list all options
./start.sh --port 5000              # use a specific port
./start.sh --data-dir ./exports     # choose where report JSON files live
./start.sh --no-scan                # only read existing JSON files
./start.sh --no-open                # print the URL; do not open a browser
./start.sh --host 0.0.0.0           # share on the local network (see below)
```

With npm, put launcher options after `--`: `npm start -- --port 5000`.

You can also set these environment variables:

| Variable | Meaning |
| --- | --- |
| `PORT` | Port to use. A value you set is strict; a busy port stops with an error. |
| `HOST` | Address to listen on. Default: `127.0.0.1`. |
| `TOKSCALE_WORKBENCH_DATA_DIR` | Folder for report JSON files. Default: `./data`. |
| `TOKSCALE_WORKBENCH_NO_SCAN` | Set to `1` to skip scanning and only read existing files. |
| `NO_OPEN` | Set to `1` to skip opening the browser. |
| `TOKSCALE_SCAN_TIMEOUT_MS` | Timeout for each report command in milliseconds. Default: `300000`. |
| `TOKSCALE_NATIVE_TIMEOUT_MS` | Passed to Tokscale for large histories. |

### Ports

The default port is `4173`. If it is busy, the launcher tries the next ports and prints the address it chose. If you pass `--port` or set `PORT`, the launcher uses that exact port and exits with a clear message if it is busy.

### Network access

`--host 0.0.0.0` lets other devices on your network open the dashboard while it runs. That exposes your usage, session titles, workspace paths and costs to that network. Leave the default `127.0.0.1` unless you trust the network and need remote access.

## Privacy and local files

- The Workbench server runs on this computer and binds to localhost by default.
- Reports are saved in `data/` (or your `--data-dir`). Report files can include session titles, workspace names and costs.
- Do not share the `data/` folder publicly. It is listed in `.gitignore`, along with `dist/` and `node_modules/`.
- Workbench does not upload reports or use analytics. Tokscale itself may contact its pricing source when it calculates costs.
- All scanning and report generation is done by the official `tokscale` CLI.

## Data and empty states

- If a report has no records, Tokscale still exits successfully with an empty list. Workbench treats that as "no usage yet", not an error.
- If Tokscale produced no usage at all, the dashboard shows a clear empty screen with a **Rescan this PC** button, an **Import JSON files** button and next steps.
- If one report command fails, the other reports still load. Tokscale keeps the previous file for the failed report (if one exists) and the UI shows a warning. Details are printed in the terminal window that runs the launcher.
- Closing the terminal window stops the server. Use `Ctrl+C` to stop it cleanly.

## If you open the dashboard without the launcher

Running `npm run dev` or `npm run preview` serves only the static UI. There is no local API in that mode, so Workbench opens with sample data and the manual import dialog. Use `./start.sh` or `npm start` for automatic PC data.

## Troubleshooting

**"The Tokscale backend could not start"**  
The Tokscale backend may not support this OS or CPU architecture, or the install did not finish. The launcher removes and reinstalls a broken backend once. If it still fails, run `./install.sh` (`install.cmd` on Windows) again and read its output. Check the [Tokscale supported platforms](https://github.com/junhoyeo/tokscale#supported-platforms).

**"No usage on this PC yet"**  
Tokscale found no AI coding session logs. Use a supported agent on this computer, then click **Rescan this PC**. If your agent stores logs in a custom folder, set that folder in Tokscale's settings or import a JSON export by hand.

**A scan takes a long time**  
Large histories are scanned once for each report. Wait for the terminal output to finish. For very large histories, set `TOKSCALE_SCAN_TIMEOUT_MS=600000` before starting.

**The browser did not open**  
The printed address still works. Copy it into your browser. The launcher skips auto-open when no desktop display is available.

**Port 4173 is in use**  
Leave the port unset and the launcher picks the next free port. Or pass `--port 5000`.

**Windows says running scripts is disabled**  
Use `start.cmd` and `install.cmd`, or open PowerShell and run `Set-ExecutionPolicy -Scope Process Bypass` for that window.

## Project layout

| Path | Purpose |
| --- | --- |
| `install.sh`, `start.sh` | Installer and launcher for macOS/Linux |
| `install.ps1`, `start.ps1`, `install.cmd`, `start.cmd` | Installer and launcher for Windows |
| `scripts/install.mjs` | Installs the backend and web UI packages, checks or repairs the backend, builds the web UI |
| `scripts/launch.mjs` | Checks setup, scans reports, starts the local API and web UI, opens the browser |
| `scripts/setup.mjs` | Shared backend install, check and repair, plus web UI build steps |
| `scripts/lib.mjs` | Shared Node helpers for install and launch |
| `server/tokscale.mjs` | Tokscale backend runner, report collector and JSON reader |
| `server/index.mjs` | Local API and static file server for the web UI |
| `src/` | React dashboard source |
| `data/` | Generated report JSON (ignored by git) |
| `dist/` | Built dashboard (ignored by git) |
| `files/screenshots/` | Screenshots from a test computer |
| `plan.md` | Repository review, design decisions and validation notes |
