# Contributing

- Run: `python3 -m http.server 8931`, then open `http://127.0.0.1:8931`. No build step.
- Needs for tests: Node 22+, Playwright and Chromium (`PLAYWRIGHT_MODULE`, `CHROMIUM` override the paths).
- Tests: `node --test --test-concurrency=1 tests/*.test.mjs tests/unit/*.test.mjs tests/server/*.test.mjs`
- Style: `eslint src` and `prettier --check "src/**/*.js"` (`.prettierrc.json`). Format changes go in their own commit.
- Branches: one per phase; merge into `main` only with the owner's approval. `main` is the live site.
- Comments explain why, especially in synchronization, deciding strikes and the state machine.
