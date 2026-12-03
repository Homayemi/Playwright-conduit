/**
 * Reproduces and verifies the idempotency failure scenario:
 *
 *   A money transfer is sent with an Idempotency-Key. The server commits the
 *   transfer (debit + credit + transaction), but the *response* is lost to a
 *   network drop before it reaches the client. The client retries with the
 *   same key. A buggy server re-processes the retry and returns a 500 (or
 *   double-spends); a correct server replays the original result.
 *
 * The test drives the transfer from inside a page via `fetch`, so Playwright's
 * `page.route` interception can:
 *   - let the server commit the first request, then `route.abort(...)` the
 *     response to simulate the network drop, and
 *   - `route.fulfill(...)` the idempotent retry from the ledger.
 *
 * Financial integrity is asserted directly against the ledger: exactly one
 * debit, one credit, and one transaction, with balances reflecting a single
 * transfer.
 */

import { test, expect, SEED } from './fixtures/ledger.fixture';
import { routeLedger, transfer } from './helpers/transferClient';

/** Same-origin host for the page + mocked API, so no CORS/preflight is involved. */
const ORIGIN = 'https://ledger.local';
const TRANSFER_URL = `${ORIGIN}/api/transfers`;
const AMOUNT = 25_00; // $25.00

test('retry after a dropped first request is idempotent: exactly one debit, one credit, one transaction', async ({ page, ledger, accounts }) => {
  const idempotencyKey = 'transfer-key-stable-001';
  await routeLedger(page, ledger, { origin: ORIGIN, dropFirstDeliveryOf: [idempotencyKey] });
  await page.goto(`${ORIGIN}/`);

  // First attempt: server commits the transfer, but the response is dropped.
  const first = await transfer(page, TRANSFER_URL, {
    from: accounts.alice,
    to: accounts.bob,
    amount: AMOUNT,
    idempotencyKey,
  });
  expect(first.ok, 'first request should fail at the network layer (dropped response)').toBe(false);

  // Retry with the SAME idempotency key.
  const retry = await transfer(page, TRANSFER_URL, {
    from: accounts.alice,
    to: accounts.bob,
    amount: AMOUNT,
    idempotencyKey,
  });

  // The regression: the retry must NOT 500 — it replays the original result.
  expect(retry.status, 'retry must not return a 500').not.toBe(500);
  expect(retry.ok).toBe(true);
  expect(retry.status).toBe(201);
  expect(retry.body?.transaction?.id).toBe('txn_1');

  // Financial integrity: a single committed movement.
  expect(ledger.countTransactions(), 'exactly one transaction').toBe(1);
  expect(ledger.countDebits(), 'exactly one debit leg').toBe(1);
  expect(ledger.countCredits(), 'exactly one credit leg').toBe(1);
  expect(ledger.countDebits(accounts.alice), 'exactly one debit on the sender').toBe(1);
  expect(ledger.countCredits(accounts.bob), 'exactly one credit on the recipient').toBe(1);

  // Balances reflect a single transfer, not a double-spend.
  expect(ledger.getBalance(accounts.alice)).toBe(SEED.alice - AMOUNT);
  expect(ledger.getBalance(accounts.bob)).toBe(SEED.bob + AMOUNT);
});

test('control: a retry that reuses a fresh key (no idempotency) double-spends — proving the assertions have teeth', async ({ page, ledger, accounts }) => {
  // Only the first request's key is dropped; the retry's fresh key is delivered.
  await routeLedger(page, ledger, { origin: ORIGIN, dropFirstDeliveryOf: ['key-A'] });
  await page.goto(`${ORIGIN}/`);

  // Buggy client: the retry generates a NEW key, so the server cannot
  // recognise it as a replay and processes the transfer a second time.
  const first = await transfer(page, TRANSFER_URL, {
    from: accounts.alice, to: accounts.bob, amount: AMOUNT, idempotencyKey: 'key-A',
  });
  expect(first.ok).toBe(false); // dropped

  const retry = await transfer(page, TRANSFER_URL, {
    from: accounts.alice, to: accounts.bob, amount: AMOUNT, idempotencyKey: 'key-B',
  });
  expect(retry.ok).toBe(true);

  // Without a stable idempotency key the money moves twice.
  expect(ledger.countTransactions()).toBe(2);
  expect(ledger.countDebits()).toBe(2);
  expect(ledger.countCredits()).toBe(2);
  expect(ledger.getBalance(accounts.alice)).toBe(SEED.alice - AMOUNT * 2);
});
