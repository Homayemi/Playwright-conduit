/**
 * Test fixtures for the mock payments ledger.
 *
 * Extends the base Playwright `test` with:
 *  - `ledger`:   a fresh MockLedger per test, reset on teardown (cleanup).
 *  - `accounts`: two seeded test accounts with known starting balances.
 *
 * Usage:
 *   import { test, expect } from '../fixtures/ledger.fixture';
 *   test('...', async ({ page, ledger, accounts }) => { ... });
 */

import { test as base } from '@playwright/test';
import { MockLedger } from '../helpers/mockLedger';

/** Starting balances for the seeded accounts, in integer minor units (cents). */
export const SEED = {
  alice: 100_00, // $100.00 sender
  bob: 0, //       $0.00 recipient
} as const;

export interface SeededAccounts {
  alice: string;
  bob: string;
}

interface LedgerFixtures {
  ledger: MockLedger;
  accounts: SeededAccounts;
}

interface LedgerOptions {
  /**
   * How the mock server handles a retried (duplicate) idempotency key.
   * Override per file with `test.use({ duplicateKeyBehavior: 'error' })` to
   * simulate the buggy server that 500s on retry. Defaults to 'replay'.
   */
  duplicateKeyBehavior: 'replay' | 'error';
}

/**
 * Helper to provision a funded source account and a destination account on a
 * fixture-provided ledger. Cleanup is handled by the `ledger` fixture's reset.
 */
export function provisionAccounts(
  ledger: MockLedger,
  opts: { source: number; destination?: number },
): { source: string; destination: string } {
  ledger.createAccount('source', opts.source);
  ledger.createAccount('destination', opts.destination ?? 0);
  return { source: 'source', destination: 'destination' };
}

export const test = base.extend<LedgerFixtures & LedgerOptions>({
  duplicateKeyBehavior: ['replay', { option: true }],

  ledger: async ({ duplicateKeyBehavior }, use) => {
    const ledger = new MockLedger({ duplicateKeyBehavior });
    await use(ledger);
    // Cleanup: drop all seeded accounts, balances and transactions.
    ledger.reset();
  },

  accounts: async ({ ledger }, use) => {
    ledger.createAccount('alice', SEED.alice);
    ledger.createAccount('bob', SEED.bob);
    await use({ alice: 'alice', bob: 'bob' });
    // Account teardown is handled by ledger.reset() above.
  },
});

export { expect } from '@playwright/test';
