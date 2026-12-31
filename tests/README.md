# Tests

One command, from the repository root:

```
node --test --test-concurrency=1 tests/*.test.mjs
```

Needs Node 20+, Playwright and a Chromium (`PLAYWRIGHT_MODULE` and `CHROMIUM` override the paths).

- `bugs.test.mjs`: regression tests for bugs B1–B10.
- `ui.test.mjs`: interface requirements (specification 3.2).
- `matches.test.mjs`: a full match in every mode with no console errors.

The harness serves `index.html` from memory with a `/*TEST*/` hook and a local broker; the published file is not changed.
3D drawing is switched off in tests: headless software WebGL loses its context. Graphics must be checked on a real device.
