# Ghost Runner

A stealthy browser automation tool built with Playwright and anti-detection plugins, with a React dashboard for managing tasks, schedules and settings. It runs as a CLI, a web UI, or a macOS/Linux/Windows desktop app.

## Features

- **Stealth mode**: persistent Chromium profile driven through `playwright-extra` and the stealth plugin.
- **Session persistence**: cookies and logins live in `user_data/` and survive between runs.
- **Record and replay**: record a task with Playwright Codegen, then run it headless.
- **Public and private tasks**: shared tasks in `tasks/public/`, local-only tasks in `tasks/private/` (git-ignored).
- **Scheduling**: cron jobs and one-time runs, with a calendar view. On macOS `caffeinate` keeps the machine awake while tasks are pending.
- **Failure tracking**: element-not-found, navigation and timeout failures are recorded and deduplicated.
- **Info gathering**: tasks can return data that the Data page keeps and displays until it expires.
- **Live logs**: execution output streams to the dashboard over Socket.io.

## Prerequisites

- Node.js 20 or newer (CI runs Node 24)
- [pnpm](https://pnpm.io)
- macOS or Linux (Windows may work but is untested)

## Install

```bash
git clone https://github.com/vinicius741/ghost-runner.git
cd ghost-runner
pnpm install
```

## Quick start

1. Log in once so the browser profile keeps your sessions, then check that it stuck:

   ```bash
   pnpm run setup-login
   pnpm run verify-login
   ```

2. Start the dashboard:

   ```bash
   pnpm run ui
   ```

   The backend listens on `http://localhost:3333` and the Vite dev server on `http://localhost:5173`.

3. On the **Tasks** page choose **Record task**, perform your steps in the Codegen window, and paste the generated code into the new task file. The file starts from [`tasks/public/template.js`](tasks/public/template.js), which documents the task format, status reporting and info-gathering metadata.

Every command, including the CLI runner, scheduler and desktop build, is listed in [AGENTS.md](AGENTS.md#commands).

## Desktop app

The Electron app bundles the backend and the dashboard. Updates are downloaded from GitHub Releases; see [Desktop updates](documentation/auto-updates.md) for releasing and signing.

The desktop app keeps its data (settings, schedule, failures, tasks, browser profile) in the Electron app data directory (a `ghost-runner/` folder inside Electron's `userData`, which is `~/Library/Application Support/Ghost Runner/` on macOS) instead of the repository, and copies the bundled tasks there on first launch.

To make the desktop shell use a server that is already running instead of its embedded backend, set `GHOST_RUNNER_SERVER_URL` (for example `http://127.0.0.1:3333`) before launching. `GHOST_RUNNER_API_URL` is accepted as a legacy name.

## More

- [Architecture](documentation/architecture.md): processes, data flow and persistence.
- [Testing guide](test/README.md)
- HTTP routes are defined in `src/server/routes/` and Socket.io events in `shared/types/socket.ts`.

## License

ISC
