# Ghost Runner — agent instructions

Ghost Runner runs stealthy Playwright browser automations ("tasks") on a schedule. It ships as a CLI, a web UI (Express + Socket.io backend, React frontend) and a macOS Electron desktop app that bundles both. This file is the single source of agent instructions; `CLAUDE.md` only imports it.

## Stack

Node + TypeScript 7 run with `tsx` (package is CommonJS; `tsconfig` uses NodeNext), Express 5, Socket.io, Zod 4, Playwright via `playwright-extra` + stealth plugin, `node-cron`/`cron-parser`. Frontend: React 19, Vite 8, Tailwind CSS 4 (v3-style JS config via `@config`), shadcn/ui on Radix. Desktop: Electron 41 + electron-builder. Package manager: **pnpm** (`pnpm-lock.yaml`); use `pnpm`, not `npm`.

## Layout

- `src/core/`: CLI entry (`index.ts`), scheduler, Codegen recorder, structured errors (`errors.ts`), the monitored page wrapper (`pageWrapper.ts`) and stdout status markers (`taskReporter.ts`).
- `src/server/`: Express + Socket.io backend. `index.ts` exports `createGhostServer()` for Electron. Keep `routes/` and `controllers/` thin; business logic goes in `services/` (`TaskRunner`, `TaskExecutionService`, scheduler) and file persistence in `repositories/`.
- `src/config/`: `runtimePaths.ts` (all file paths) and `browserConfig.ts` (launch, profiles, stealth).
- `electron/`: main process (`main.ts`), preload, and `lib/` (window, tray, backend, network, paths, updater).
- `shared/types/`: types shared by frontend and backend, re-exported from `index.ts`. Frontend imports `@shared/types`; backend uses a relative path.
- `frontend/src/`: `components/shell/` (sidebar, page ids), `components/pages/` (one per page), `components/dashboard/` (feature widgets), `components/common/`, `components/ui/` (shadcn primitives), `hooks/`, `lib/`.
- `tasks/public/` (shared) and `tasks/private/` (local, gitignored): task modules. Persistent browser profile: `user_data/` (gitignored). JSON state at the repo root in dev: `schedule.json`, `settings.json`, `failures.json`, `info-gathering.json`.

## Commands

```bash
pnpm run ui                  # dev: backend :3333 + frontend :5173 (dev-runner.ts)
pnpm run ui:prod             # build frontend, serve it from Express
pnpm run bot -- --task=name  # run one task from the CLI
pnpm run record -- --name=my_task --type=public   # Codegen recorder; --type=private for sensitive flows
pnpm run schedule            # headless scheduler from schedule.json
pnpm run setup-login / verify-login               # maintain the persistent Chromium profile

pnpm run electron:dev        # verified frontend build + server + electron, then launch
pnpm run electron:dist       # macOS .dmg/.zip into release/
pnpm release                 # publish the next patch release (see Releasing)

pnpm test                    # backend tests matching test/**/*.test.js
pnpm exec tsx --test 'test/**/*.test.ts'          # backend TypeScript tests (not run by pnpm test)
pnpm run test:coverage       # c8 over the .js backend tests
cd frontend && pnpm run test:run                  # frontend Vitest, single run
cd frontend && pnpm run lint                      # ESLint (frontend only)
```

Run the TypeScript tests yourself when you touch backend code: `pnpm test` does not pick them up. Report any failures you see, and say which ones were already failing before your change.

## Rules and gotchas

- **Electron loads `frontend/dist/`, not `frontend/src/`.** After any frontend change, run `pnpm run build:frontend` (or `electron:dev`, which rebuilds) before testing in Electron; `electron:start` alone loads stale UI. `build:frontend:verified` cleans, builds, verifies and writes `.build-manifest.json`.
- **Paths:** use the exports of `src/config/runtimePaths.ts`, never hardcoded paths. In dev, data lives in the repo root; in the packaged app, in `GHOST_RUNNER_DATA_DIR` (`~/Library/Application Support/Ghost Runner/ghost-runner/` on macOS), and bundled files are copied there on first run by `initializeRuntimeStorage()`.
- **ASAR:** packaged code sits in a read-only ASAR archive that cannot be a child-process `cwd`. `TaskRunner` spawns with the archive's parent directory; keep that for every spawn (tasks, scheduler, setup-login).
- **Never delete `user_data/`** — it holds the logged-in browser sessions. Tests must not touch it.
- **Tasks** are JS modules exporting `async function run(page)`; return `{ data, metadata: { category, ttl, dataType } }` for info-gathering tasks. Name files `snake_case.js` to match `--task=`. Task names are validated against path traversal (`taskValidators`).
- **Status markers:** tasks report through stdout markers (`[TASK_STATUS:STARTED|COMPLETED|FAILED|COMPLETED_WITH_DATA]`), parsed by `src/server/utils/taskParser.ts`. A new status goes in `shared/types/task.ts` (type and `isValidTaskStatus`), `taskReporter.ts` and the switch in `TaskExecutionService`.
- **Error types:** a new `TaskError` subclass in `src/core/errors.ts` (and `isTaskError`) also needs its type in `FAILURE_ERROR_TYPES` (`shared/types/failure.ts`), otherwise `FailureRepository` stores it as `unknown`. The frontend `FAILURE_TYPES` record then fails to compile until it has a label.
- **Task source editing:** `GET /api/tasks/:taskName/source` returns content plus `sourceOrigin` (`writable`/`bundled`) and `saveType`; edits are saved through `POST /api/upload-task` after a `vm.Script` syntax check. Bundled/root tasks save as public overrides in writable storage.
- **Failures** dedupe: the same error within 24 h increments `count` in `failures.json`.
- **`cron-parser`:** import by name (`import { CronExpressionParser } from 'cron-parser'`); the default import resolves to the CJS module object in the browser bundle.
- **Theme:** one dark "Noir" theme. Use token classes (`bg-background`, `bg-card`, `text-muted-foreground`, `text-faint`, …) defined as CSS variables in `frontend/src/index.css` and mapped in `tailwind.config.js`; never raw palette colors. No decorative motion: no entrance animations, glows, blurs or gradients.
- **Types:** no `any` (a few Playwright internals excepted); catch `unknown` and narrow with type guards.
- **Electron security:** keep `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`; external URLs open in the system browser.
- After editing `schedule.json`, `settings.json` or `failures.json` by hand, load the UI to confirm the parser accepts them.

## Releasing

- `pnpm release` publishes the next patch of `main` (`minor`, `major` or an exact `X.Y.Z` also work; `--dry-run` previews). It only needs `gh` signed in with push access: GitHub Actions builds, signs and verifies every installer, and publishes only after all files are attached.
- `pnpm release:verify vX.Y.Z` checks an existing release. The **Signed test build** workflow builds signed installers from a branch without releasing.
- Never sign or publish macOS builds locally. See `documentation/auto-updates.md`.

## Commits and PRs

- Conventional commits, scope encouraged: `feat(server): add failure dedupe`.
- PRs describe behavior changes and affected commands, and include screenshots or terminal output for UI/CLI changes. Mention manual flows you ran (login setup, scheduler dry runs) and the test commands above.
- Never commit secrets, `.env`, `user_data/` or `tasks/private/`. Document required env keys in `documentation/`.
