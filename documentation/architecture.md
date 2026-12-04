# Architecture

Ghost Runner is three cooperating layers. Tasks run as separate child processes; the server orchestrates them and never drives Playwright itself.

```mermaid
flowchart LR
  UI["Frontend (React + Vite)"] <-->|REST + Socket.io| API["Express + Socket.io server"]
  API -->|spawn| TR[TaskRunner]
  TR -->|"pnpm run bot"| CORE["Core runtime (Playwright)"]
  CORE -->|stdout status markers| API
  API -->|spawn| SCH[Scheduler process]
  SCH -->|"tsx src/core/index.ts"| CORE
  API <--> FS[("JSON state files")]
  CORE <--> UD[("user_data/ browser profile")]
```

1. **Core runtime** (`src/core/`): runs one task per process and reports status on stdout. A separate headless scheduler process spawns tasks on cron and one-time schedules.
2. **Server** (`src/server/`): REST API plus Socket.io. Spawns task processes, parses their stdout, persists results and streams logs to the UI.
3. **Frontend** (`frontend/`): pages for running and scheduling tasks, failures, collected data, logs and settings.

## Why it is built this way

- **Process isolation.** A crashing or hanging task cannot take the server down.
- **Status over stdout.** Tasks tell the server what happened with `[TASK_STATUS:<STATUS>]<json>` lines (`STARTED`, `COMPLETED`, `COMPLETED_WITH_DATA`, `FAILED`). The format is a contract between `taskReporter.ts` and `taskParser.ts`; the status names live in `shared/types/task.ts`.
- **JSON files as the database.** Everything but the browser profile is a small JSON file. Their locations come from `src/config/runtimePaths.ts`: the repository root in development, the Electron data directory when packaged.
- **Structured errors.** `pageWrapper.ts` turns Playwright timeouts and navigation errors into `TaskError` subclasses (`errors.ts`) so the server can group failures by type.

## Runtime flows

**Run a task from the UI**: `POST /api/run-task` -> `TaskExecutionService.execute()` -> `TaskRunner` spawns the `bot` script -> the core launches the browser and runs the task -> status markers on stdout are parsed -> failures and data are persisted -> Socket.io broadcasts logs and status.

**Schedule**: the UI saves `schedule.json` through `POST /api/schedule`, the server restarts the scheduler process, and the scheduler spawns the same task process at each due time. One-time entries are removed from `schedule.json` after they run.

**Info gathering**: a task returns `{ data, metadata }`, `taskReporter` emits `COMPLETED_WITH_DATA`, and the server stores the entry in `info-gathering.json` with an expiry derived from `metadata.ttl`.

**Failures**: structured errors become `failures.json` records; the same task and error type within 24 hours increments `count` instead of adding a record.

## Persistent state

| File or directory | Holds |
|-------------------|-------|
| `settings.json` | Browser settings: geolocation, headless, profile and channel |
| `schedule.json` | Cron and one-time schedule |
| `failures.json` | Deduplicated task failures |
| `info-gathering.json` | Cached results of info-gathering tasks |
| `scheduler.log` | Scheduler process log |
| `failure-artifacts/` | Screenshots and HTML captured when a task fails |
| `user_data/` | Persistent Chromium profile with the logged-in sessions |

## Where to look

- Routes: `src/server/routes/`; Socket.io event payloads: `shared/types/socket.ts`.
- Task process entry: `src/core/index.ts`; scheduler: `src/core/scheduler.ts`.
- Orchestration: `src/server/services/TaskExecutionService.ts`, `TaskRunner.ts`.
- Frontend shell and pages: `frontend/src/components/shell/`, `frontend/src/components/pages/`.
