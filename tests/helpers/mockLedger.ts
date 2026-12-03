/**
 * In-memory mock ledger used to reproduce the idempotency failure scenario.
 *
 * The Conduit backend this repo targets has no money/ledger domain, so this
 * module stands in for a payments service: it owns accounts with balances and
 * records every money movement as a single transaction made up of a debit leg
 * and a credit leg.
 *
 * It is deliberately *idempotent*: a transfer carrying an Idempotency-Key that
 * has already been applied is replayed (the original result is returned) rather
 * than processed again. That is exactly the property the regression test guards
 * against losing — a naive server re-processes the retry and either double-spends
 * or blows up with a 500 on the duplicate transaction.
 *
 * All amounts are integer minor units (cents) to avoid floating point drift.
 */

export type LegType = 'debit' | 'credit';

export interface Account {
  id: string;
  /** Balance in integer minor units (cents). */
  balance: number;
}

export interface TransactionLeg {
  accountId: string;
  type: LegType;
  amount: number;
}

export interface LedgerTransaction {
  id: string;
  idempotencyKey: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  legs: TransactionLeg[];
  createdAt: string;
}

export interface TransferRequest {
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  idempotencyKey: string;
}

export interface TransferResult {
  status: number;
  body: { transaction?: LedgerTransaction; error?: string };
  /** True when this result was served from the idempotency store (a retry). */
  replayed: boolean;
}

export interface MockLedgerOptions {
  /**
   * How the server responds to a transfer whose Idempotency-Key was already
   * applied:
   *  - 'replay' (default): return the original result — the correct, fixed
   *    behavior.
   *  - 'error': surface a 500, as a buggy server does when the duplicate key
   *    hits a unique constraint on insert, WITHOUT re-applying the side
   *    effects. This is the "known server bug" the regression test reproduces.
   */
  duplicateKeyBehavior?: 'replay' | 'error';
}

export class MockLedger {
  private accounts = new Map<string, Account>();
  private transactions: LedgerTransaction[] = [];
  private idempotencyStore = new Map<string, TransferResult>();
  private nextTxnId = 1;

  constructor(private readonly options: MockLedgerOptions = {}) {}

  /** Seed an account with a starting balance (cents). */
  createAccount(id: string, initialBalance: number): Account {
    const account: Account = { id, balance: initialBalance };
    this.accounts.set(id, account);
    return account;
  }

  getBalance(id: string): number {
    const account = this.accounts.get(id);
    if (!account)
      throw new Error(`Unknown account: ${id}`);
    return account.balance;
  }

  /**
   * Apply a transfer. Idempotent on `idempotencyKey`: a key that has already
   * been applied returns the original result with no further side effects.
   */
  processTransfer(req: TransferRequest): TransferResult {
    const existing = this.idempotencyStore.get(req.idempotencyKey);
    if (existing) {
      if (this.options.duplicateKeyBehavior === 'error') {
        // Buggy server: the duplicate idempotency key violates a unique
        // constraint and surfaces as a 500. Crucially, no new side effects are
        // applied — the money still moved exactly once on the first request.
        return {
          status: 500,
          body: { error: 'duplicate key value violates unique constraint "transactions_idempotency_key"' },
          replayed: true,
        };
      }
      return { ...existing, replayed: true };
    }

    const from = this.accounts.get(req.fromAccountId);
    const to = this.accounts.get(req.toAccountId);

    if (!from || !to)
      return { status: 404, body: { error: 'Account not found' }, replayed: false };
    if (req.amount <= 0)
      return { status: 422, body: { error: 'Amount must be positive' }, replayed: false };
    if (from.balance < req.amount)
      return { status: 422, body: { error: 'Insufficient funds' }, replayed: false };

    // Commit the side effects exactly once per idempotency key.
    from.balance -= req.amount;
    to.balance += req.amount;

    const transaction: LedgerTransaction = {
      id: `txn_${this.nextTxnId++}`,
      idempotencyKey: req.idempotencyKey,
      fromAccountId: req.fromAccountId,
      toAccountId: req.toAccountId,
      amount: req.amount,
      legs: [
        { accountId: req.fromAccountId, type: 'debit', amount: req.amount },
        { accountId: req.toAccountId, type: 'credit', amount: req.amount },
      ],
      createdAt: new Date().toISOString(),
    };
    this.transactions.push(transaction);

    const result: TransferResult = {
      status: 201,
      body: { transaction },
      replayed: false,
    };
    this.idempotencyStore.set(req.idempotencyKey, result);
    return result;
  }

  /** All committed transactions (optionally filtered to one idempotency key). */
  getTransactions(idempotencyKey?: string): LedgerTransaction[] {
    if (idempotencyKey === undefined)
      return [...this.transactions];
    return this.transactions.filter(t => t.idempotencyKey === idempotencyKey);
  }

  countTransactions(idempotencyKey?: string): number {
    return this.getTransactions(idempotencyKey).length;
  }

  private countLegs(type: LegType, accountId?: string): number {
    return this.transactions
      .flatMap(t => t.legs)
      .filter(leg => leg.type === type && (accountId === undefined || leg.accountId === accountId))
      .length;
  }

  countDebits(accountId?: string): number {
    return this.countLegs('debit', accountId);
  }

  countCredits(accountId?: string): number {
    return this.countLegs('credit', accountId);
  }

  /** Reset all state — used for per-test cleanup. */
  reset(): void {
    this.accounts.clear();
    this.transactions = [];
    this.idempotencyStore.clear();
    this.nextTxnId = 1;
  }
}
