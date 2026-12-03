# Playwright Conduit

Test automation suite for the [Conduit](https://conduit.bondaracademy.com) demo
application (a RealWorld-style blogging platform), built with
[Playwright](https://playwright.dev) and TypeScript.

## What's covered

- **UI + hybrid tests** — article create/read/delete flows driven through the
  browser, with network mocking and API-seeded test data.
- **API regression suite** (`tests/api/`) — pure API tests (no browser) over
  auth, articles, comments, favorites and tags, with per-worker login and
  self-cleaning test data so they run safely in parallel.
- **Idempotency & financial-integrity tests** — reproductions of a
  network-drop-then-retry scenario against a mock payments ledger, asserting
  exactly one debit, one credit and one transaction.
- **Authentication setup** — a Playwright `setup` project that logs in once and
  reuses stored auth state across the browser suites.

## Project layout

| Path | Purpose |
|------|---------|
| `tests/` | UI and hybrid specs + auth setup |
| `tests/api/` | API regression suite (own config) |
| `playwright.config.ts` | Default config (UI/browser projects) |
| `playwright.api.config.ts` | API regression config (the merge gate) |
| `.github/workflows/` | CI: API regression runs on every pull request |

## Running

```bash
npm ci
npx playwright install        # browsers, for the UI suite

npm test                      # full UI/browser suite
npm run test:api              # API regression suite only
