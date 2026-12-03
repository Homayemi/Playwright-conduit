/**
 * Idempotency network-failure reproduction.
 *
 * Scenario: a transfer is sent with a unique Idempotency-Key. The server
 * processes it successfully, but the *response* is lost to a dropped network
 * connection, so the client never gets the ack. The client retries with the
 * exact same key + payload. The known server bug surfaces the duplicate key as
 * a 500 Internal Server Error — yet, critically, the money must still have
 * moved exactly once.
 *
 * This spec reproduces the 500 and asserts full data/ledger integrity despite
 * it. The mock ledger runs in its buggy mode via `test.use` below.
 *
 * Units are whole Naira (₦) integers.
 */

import { test, expect, provisionAccounts } from './fixtures/ledger.fixture';
import { routeLedger, transfer } from './helpers/transferClient';

/** Same-origin host for the page + mocked API (no CORS/preflight). */
const ORIGIN = 'https://bank.local';
const TRANSFER_URL = `${ORIGIN}/api/transfers`;

const INITIAL_SOURCE_BALANCE = 50_000; // ₦50,000 funded source
const TRANSFER_AMOUNT = 5_000; //         ₦5,000 transfer

// Run the mock server in its buggy mode: a retried idempotency key 500s.
test.use({ duplicateKeyBehavior: 'error' });

test('dropped first response + retry returns 500 but debits/credits exactly once', async ({ page, ledger }) => {
  // --- Setup: provision a funded source account and a destination account. ---
  const accounts = provisionAccounts(ledger, {
    source: INITIAL_SOURCE_BALANCE,
    destination: 0,
  });
  const idempotencyKey = `transfer-${Date.now()}-${Math.random().toString(16).slice(2)}`;

  await routeLedger(page, ledger, { origin: ORIGIN, dropFirstDeliveryOf: [idempotencyKey] });
  await page.goto(`${ORIGIN}/`);

  // --- Step 1: First request & lost response. ---
  // The server commits the transfer, but the response is aborted on the wire.
  const first = await transfer(page, TRANSFER_URL, {
    from: accounts.source,
    to: accounts.destination,
    amount: TRANSFER_AMOUNT,
    idempotencyKey,
  });
  expect(first.ok, 'first request should fail at the network layer (dropped response)').toBe(false);

  // --- Step 2: The retry & 500 assertion. ---
  // Same Idempotency-Key and payload → the known 500 server bug.
  const retry = await transfer(page, TRANSFER_URL, {
    from: accounts.source,
    to: accounts.destination,
    amount: TRANSFER_AMOUNT,
    idempotencyKey,
  });
  expect(retry.ok, 'retry response is received, not dropped').toBe(true);
  expect(retry.status, 'retry surfaces the known 500 Internal Server Error').toBe(500);

  // --- Step 3: Data & ledger integrity verification (despite the 500). ---

  // 1. Source account debited exactly once → ₦45,000, not ₦40,000.
  expect(ledger.getBalance(accounts.source)).toBe(INITIAL_SOURCE_BALANCE - TRANSFER_AMOUNT);
  expect(ledger.countDebits(accounts.source), 'source debited exactly once').toBe(1);

  // 2. Destination account credited exactly once → ₦5,000.
  expect(ledger.getBalance(accounts.destination)).toBe(TRANSFER_AMOUNT);
  expect(ledger.countCredits(accounts.destination), 'destination credited exactly once').toBe(1);

  // 3. Exactly one transaction recorded, with matching debit/credit entries.
  const transactions = ledger.getTransactions(idempotencyKey);
  expect(transactions, 'exactly one transaction for this key').toHaveLength(1);
  expect(ledger.countTransactions(), 'exactly one transaction overall').toBe(1);

  const legs = transactions[0].legs;
  const sumDebits = legs.filter(l => l.type === 'debit').reduce((sum, l) => sum + l.amount, 0);
  const sumCredits = legs.filter(l => l.type === 'credit').reduce((sum, l) => sum + l.amount, 0);
  expect(sumDebits, 'Σ debits = ₦5,000').toBe(TRANSFER_AMOUNT);
  expect(sumCredits, 'Σ credits = ₦5,000').toBe(TRANSFER_AMOUNT);
  expect(sumDebits, 'Σ debits = Σ credits').toBe(sumCredits);

  // --- Teardown: the `ledger` fixture resets all accounts, balances and
  // transactions after the test completes (see tests/fixtures/ledger.fixture.ts). ---
});
