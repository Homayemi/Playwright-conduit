/**
 * Shared helpers for driving transfers against the mock ledger through
 * Playwright network interception.
 *
 * The transfer is issued from inside a page via `fetch`, so `page.route` can
 * intercept it and simulate a dropped response. The page and the mocked API
 * share one origin, so no CORS/preflight is involved.
 */

import type { Page } from '@playwright/test';
import type { MockLedger } from './mockLedger';

export interface TransferClientResponse {
  ok: boolean;
  status: number;
  body?: { transaction?: { id: string }; error?: string };
  /** Set when `fetch` rejected — i.e. the response was dropped on the wire. */
  error?: string;
}

export interface RouteLedgerOptions {
  /** Origin that serves both the page document and the mocked API. */
  origin: string;
  /**
   * Idempotency keys whose *first* delivery has its response aborted, to
   * simulate the server committing the request but the client never receiving
   * the ack. Later deliveries (and unlisted keys) are fulfilled normally.
   */
  dropFirstDeliveryOf: string[];
}

/**
 * Wires a same-origin document and the `/api/transfers` endpoint onto the page,
 * backed by `ledger`. The ledger decides the response (201 replay, 500 bug,
 * 4xx validation); this layer only models the transport, including the drop.
 */
export async function routeLedger(
  page: Page,
  ledger: MockLedger,
  opts: RouteLedgerOptions,
): Promise<void> {
  const deliveries = new Map<string, number>();

  await page.route(`${opts.origin}/`, route =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>ledger</title>' }),
  );

  await page.route(`${opts.origin}/api/transfers`, async route => {
    const key = route.request().headers()['idempotency-key'];
    const payload = route.request().postDataJSON();

    // The server always processes: the first delivery of a key commits the
    // side effects, later deliveries are handled per the ledger's config.
    const result = ledger.processTransfer({ ...payload, idempotencyKey: key });

    const deliveryCount = (deliveries.get(key) ?? 0) + 1;
    deliveries.set(key, deliveryCount);

    if (opts.dropFirstDeliveryOf.includes(key) && deliveryCount === 1) {
      await route.abort('connectionreset');
      return;
    }

    await route.fulfill({
      status: result.status,
      contentType: 'application/json',
      body: JSON.stringify(result.body),
    });
  });
}

/** Issues a transfer from inside the page; a dropped response surfaces as `ok: false`. */
export async function transfer(
  page: Page,
  url: string,
  args: { from: string; to: string; amount: number; idempotencyKey: string },
): Promise<TransferClientResponse> {
  return page.evaluate(async ({ url, from, to, amount, idempotencyKey }) => {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({ fromAccountId: from, toAccountId: to, amount }),
      });
      return { ok: true, status: res.status, body: await res.json() };
    } catch (err) {
      return { ok: false, status: 0, error: String(err) };
    }
  }, { url, ...args });
}
