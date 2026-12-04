# Testing

Commands for every suite are in [AGENTS.md](../AGENTS.md#commands). `pnpm test` only runs the `.js` backend tests; the TypeScript backend tests need the separate `tsx --test` command listed there.

## Where tests live

| Path | Covers |
|------|--------|
| `test/unit/` | Single functions and classes with their collaborators mocked |
| `test/integration/` | HTTP routes through Supertest, using `createTestApp()` from `test/fixtures/server.js` |
| `test/electron/`, `test/scripts/` | Updater logic and release tooling |
| `frontend/src/**/*.test.tsx` | Vitest and Testing Library, next to the component; global setup in `frontend/src/test/setup.ts` |

Backend tests use `node:test` and `node:assert`. Good starting points to copy: `test/unit/utils/taskParser.test.ts` (pure unit test) and `test/integration/api/tasks.test.ts` (route test).

## Rules

- Never touch `user_data/` or launch a real browser; mock the filesystem, `child_process` and Playwright.
- State files (`settings.json`, `schedule.json`, `failures.json`, `info-gathering.json`) resolve through `src/config/runtimePaths.ts`; point `GHOST_RUNNER_DATA_DIR` at a temp directory instead of writing to the repository.
