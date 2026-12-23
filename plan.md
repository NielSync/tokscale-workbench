# Tokscale Workbench — project plan

## 1. What Tokscale is today

Tokscale is a Rust-backed CLI and terminal UI that reads local session logs from coding agents and reports token use and estimated cost. The reviewed repository is `junhoyeo/tokscale` at commit `dc0f16e` (version `4.27.2`, 22 Dec 2026).

Relevant tools and export commands:

| Tool | Command | Export shape |
| --- | --- | --- |
| Models | `tokscale models --json` | `groupBy`, `entries[]`, `totalInput`, `totalOutput`, `totalCacheRead`, `totalCacheWrite`, `totalMessages`, `totalCost`, `undatedTokens` |
| Monthly | `tokscale monthly --json` | `entries[]` with `month`, `models`, token buckets, `messageCount`, `cost`; plus `totalCost` |
| Hourly | `tokscale hourly --json` | `entries[]` with `hour`, `clients`, `models`, token buckets, `messageCount`, `turnCount`, `cost` |
| Sessions | `tokscale sessions --json` | `sessions[]` with `client`, `sessionId`, `title`, `workspace`, `models`, token buckets, `cost`, `firstActiveMs`, `lastActiveMs`; plus `totalCost` |
| Graph | `tokscale graph --output graph.json` | `meta.dateRange`, `summary`, `years`, `contributions[]`, optional `timeMetrics`; each day has `totals`, `intensity`, `tokenBreakdown` and `clients[]` |

The existing `packages/frontend` is the production Next.js social site. It depends on Postgres, authentication and deployment infrastructure, so it is not a good base for a small local viewer. The JSON exports already contain everything a local visual dashboard needs.

## 2. Product idea

**Tokscale Workbench** is a local-first web dashboard for Tokscale usage. Started with the bundled launcher, it installs the Tokscale CLI, scans this computer’s coding-agent logs, and opens with the real reports already loaded. Opened without the launcher, it falls back to a realistic sample and manual JSON imports. Reports stay on the computer.

### Goals

- Install Tokscale and start a dashboard that reads the computer’s usage without manual exports.
- Refresh the dashboard with one click by rerunning Tokscale against local session logs.
- Show the main story in one overview: spend, tokens, models, agents and recent sessions.
- Let users inspect models and sessions with search, filters, sorting and detail panels.
- Use the contribution graph for a calendar heatmap, weekday rhythm and time-of-day view.
- Make importing real `tokscale` exports obvious and robust through automatic file-type detection.
- Work well on desktop and mobile, with keyboard-friendly controls.

### Non-goals

- No leaderboard, login, submission or social features.
- No replacement for the CLI parser or pricing engine.
- No remote backend, database, analytics or upload of user data. The launcher uses a small local HTTP server only.
- No editing of Tokscale source files; the original repo is used only as a format reference.

## 3. Views

1. **Overview** — headline metrics; token flow over time (tokens or cost); token mix; top models; coding-agent split; recent sessions.
2. **Models** — ranked bar chart with a metric switch; search, agent filter, sortable table; token composition bars.
3. **Activity** — contribution heatmap; weekday pattern; hour-of-day rhythm when hourly data exists; month-by-month table.
4. **Sessions** — session metrics; search, agent filter and sort; table with a detail drawer for one session.
5. **Data & import** — in launcher mode, shows the PC source, update time and a Rescan button. Manual drag-and-drop, file picking, loaded sources and CLI commands stay as a fallback. In static mode this is the only import path.

Any view shows a useful empty state when its source export is missing.

## 4. Data rules

- `graph` is the source of truth for totals, daily activity and token mix when present.
- `models` entries are grouped by model + provider for display. Graph client rows are used as a fallback when no models export is loaded.
- `monthly` is used when loaded; otherwise month totals are rolled up from graph days.
- `hourly` is used only when loaded.
- `sessions` is used only when loaded.
- A file is identified by shape, not filename:
  - array `sessions` → sessions
  - `contributions` + `summary` → graph
  - `entries` with `month` → monthly
  - `entries` with `hour` → hourly
  - other `entries` → models
- Both camelCase export keys and snake_case core keys are accepted for graph files.
- Importing replaces the same source type and keeps the other imported sources. The sample dataset is replaced on the first import.
- In launcher mode, reports live in `data/` (or `--data-dir`) and reach the browser through `/api/data`. The browser uses the same parsing and grouping rules for launcher reports and manual files.
- Each report command overwrites its file only on success. A failed command keeps the previous file (if one exists) and adds a warning.
- `--no-scan` skips Tokscale and reads recognized JSON reports already in the data folder. The newest file wins for each report type.

## 5. Technical design

- **Stack:** Vite, React, TypeScript, Recharts for charts, Lucide for icons, self-hosted fonts. Plain CSS with design tokens. A small Node HTTP server (`server/`) serves the built UI and a local JSON API using only Node built-ins and the bundled `tokscale` package.
- **State:** one dataset object in `App`; the app requests `/api/data` on first mount and falls back to the sample workspace when the API is absent; pure normalization and derivation functions live in `src/data`; views receive derived data.
- **Sample data:** a deterministic script generates realistic `graph`, `models`, `monthly`, `hourly` and `sessions` JSON files. These double as format examples.
- **File structure:**
  - `src/types.ts` — normalized data types
  - `src/data/normalize.ts` — file detection, parsing, grouping and derived totals
  - `src/data/demo.ts` — sample dataset assembled through the same normalizers
  - `src/components` — shared cards, drawer, modal, heatmap, charts, sidebar, top bar
  - `src/views` — Overview, Models, Activity, Sessions
  - `src/styles.css` — tokens, layout, components and responsive rules
  - `server/tokscale.mjs` — finds the bundled CLI, runs the five reports, writes and reads report JSON, detects report shapes
  - `server/index.mjs` — local API and static file server with port fallback
  - `scripts/install.mjs`, `scripts/launch.mjs`, `scripts/lib.mjs` — installer, launcher and setup helpers
  - `install.sh`, `start.sh`, `install.ps1`, `start.ps1`, `install.cmd`, `start.cmd` — user-facing installer and launcher scripts
- **Accessibility:** semantic buttons, visible focus, labeled controls, `aria-label` on chart data points, Escape to close overlays, reduced-motion support.

## 6. Visual direction

“Editorial field notes for token usage”: a deep forest sidebar, warm paper canvas, crisp ink typography, serif display headlines, monospace labels and bright lime/orange/blue data accents. Comparison is the main visual device: stacked flow, share bars, ranked rows and a compact calendar heatmap.

## 7. Validation

- Run the production build and TypeScript check.
- Start the dev server and preview it.
- Check the overview renders with sample data.
- Exercise navigation, model search/filter, heatmap hover, session drawer, import modal and file import.
- Check a narrow viewport for layout overflow.

## 8. After this version

- CSV/PNG report export.
- Saved comparison periods and budgets.
- Multi-file history and a pricing lookup view.

## 9. Build outcome

- Built **Tokscale Workbench** at the workspace root with Vite, React and TypeScript. A local Node server now serves the launcher reports; no remote service is used.
- Added Overview, Models, Activity and Sessions views, a session detail drawer and an import dialog with drag-and-drop, file picking, auto-detection, sample reset and copyable CLI commands.
- Added deterministic sample exports for all five report types and a script (`npm run demo`) that regenerates them.
- Added a responsive layout that switches from a forest sidebar to a compact top bar at 1180px, keeps all tables readable at 390px, and has no page-level horizontal overflow from 390px to 1440px.
- Verified the production build (`tsc --noEmit` and `vite build`) and tested the main flows in a browser: navigation, chart toggle, heatmap hover, model and session filters, sorting, detail drawer, import dialog, copy, bad-file messages, camelCase and snake_case graph imports, partial imports and sample reset.
- The build reports one large JS chunk (about 270 kB gzipped); this is a note, not a build failure. A future change can lazy-load chart code.

## 10. Installer and launcher integration

- Added launchers for each platform:
  - macOS/Linux: `./start.sh` (installs if needed, scans, serves, opens the browser) and `./install.sh` (`--launch` continues into the dashboard).
  - Windows: `start.cmd`, `start.ps1`, `install.cmd`, `install.ps1` (`-Launch`).
  - npm: `npm start` and `npm run setup`.
- Initially pinned `tokscale@4.27.2` as a local dependency. This changed to installing the latest release at install time (see the update below). The installer runs `npm install`, verifies the CLI with `tokscale --version`, and builds the UI. No global install or admin rights are needed.
- The launcher runs `tokscale graph --no-spinner`, then `models --json`, `monthly --json`, `hourly --json` and `sessions --json` (all with `--no-spinner`). Each output is parsed and written atomically to `data/<kind>.json` (or `--data-dir`).
- The local server binds to `127.0.0.1` by default on port `4173` and tries the next ports when the default is busy. It serves `dist/` and exposes `/api/data`, `/api/refresh` and `/api/health`. Refresh is POST-only and rejects cross-site requests; browser requests are checked with `Sec-Fetch-Site` so the local preview proxy also works.
- The browser requests `/api/data` on first load. In launcher mode, Overview, the sidebar, the top bar, the Data & import dialog and the empty screen all show that the data comes from this PC, with a Rescan control. Manual imports still work and replace matching report types until a rescan. Without the API, the app keeps the sample workspace and manual import flow.
- Empty reports are treated as “no usage yet”, not errors. If some reports fail, the remaining reports load and the warnings appear in the terminal, the empty state and the import dialog.
- Validation:
  - Production build passes (`tsc --noEmit && vite build`); Vite still notes one large JS chunk (about 273 kB gzipped).
  - End-to-end test with synthetic Claude Code and Codex logs in a temporary home folder: all five reports were collected, the API returned 291,210 tokens and $0.49, and the UI showed “Live from this PC”.
  - Checked live Overview, Models, Activity, Sessions, the session drawer and the Data & import dialog at desktop width. Rescan loaded 5 reports; a manual model import switched the source label to “Manual import”; the next rescan restored PC data.
  - Checked phone, tablet and desktop widths from 390 to 1440 px: no page or top-bar overflow.
  - Empty home folder produced an empty live workspace with next steps and no warnings; rescan from that screen finished cleanly.
  - `--no-scan --data-dir` loaded existing graph, models and sessions reports, skipped an unrelated JSON file with a warning, and did not run Tokscale.
  - API checks returned the expected 403/404/405 responses, blocked path traversal outside `dist/`, and rejected cross-site refresh requests.
  - `./install.sh`, `./start.sh --no-scan`, `./install.sh --launch`, default localhost binding, automatic fallback from 4173 to 4174 and the strict busy-port error all worked.
  - Not run in this environment: the Windows `.ps1`/`.cmd` launchers, a machine with real agent logs, and the browser auto-open path. The test data was synthetic.

### Backend and web UI launcher update

- Tokscale has no separate local backend package. Its backend is the CLI plus the native Rust core. The public leaderboard backend is part of a Next.js social app (PostgreSQL + GitHub sign-in), so Workbench does not install it and stays local-only.
- Added shared setup code in `scripts/setup.mjs`, used by both the launcher and the installer. It verifies the backend starts with `tokscale --version`. If the package is missing, it installs it. If the backend is broken, it removes only `node_modules/tokscale` and `node_modules/@tokscale`, then installs again. npm `install` alone does not restore a missing file inside an installed package (tested).
- The launcher now checks the backend and builds the web UI when needed on every start. It installs missing build tools before a build. It prints backend and web UI status before scanning and serving. The installer uses the same backend check and repair steps and reports three phases: install packages, check backend, build web UI.
- Validation in a clean project copy without `node_modules` or `dist`, with synthetic logs:
  - First `./start.sh --no-open --port 4191` installed the backend and web UI packages, built the web UI, started the local API, and served all five reports (291,210 tokens, $0.4889, no warnings).
  - Removed the native Tokscale binary, then started again on port 4192: the launcher reported the broken backend, removed and reinstalled it, restored the binary, and served the same five reports.
  - `node scripts/install.mjs` completed all three steps and exited 0.
  - The existing preview API stayed healthy.
  - Not tested: the Windows wrappers and the missing-build-tools repair path on a real machine. The broken-backend test used Linux.

### Latest-backend and ZIP package update

- Removed the `tokscale` version pin. `package.json` now lists `"tokscale": "latest"`. The setup step still runs the locked install for the web UI, then runs `npm install tokscale@latest --no-save --package-lock=false` so each fresh install or repair gets the latest Tokscale release without changing `package.json` or `package-lock.json`.
- Later starts reuse the installed backend and do not contact npm for updates. Run the installer to update an existing backend.
- Updated installer text, README and the import dialog's format note. Added `files/*.zip` to `.gitignore`.
- Added `files/tokscale-workbench.zip` (about 1.2 MB): launcher and installer scripts for all platforms, prebuilt `dist/`, local server, source, lockfile, README and the overview screenshot. It excludes `node_modules`, `data/`, `.git` and the ZIP itself.
- Validation: npm latest was `4.27.2` at build time. Extracted the rebuilt ZIP into a clean folder and ran `./start.sh --no-open --port 4196` with synthetic logs. It installed the backend and web UI packages, reported the latest version, served the page and all five reports (291,210 tokens, $0.4889, no warnings), and left `package.json` and `package-lock.json` byte-for-byte unchanged. Build and syntax checks passed.
- Not tested: a newer Tokscale release than 4.27.2 (none existed at build time), Windows wrappers, and real agent logs.
