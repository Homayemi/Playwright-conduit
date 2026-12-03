/**
 * Fixtures for the API regression suite.
 *
 * - `token`:       a worker-scoped auth token (one login per worker, reused
 *                  across that worker's tests for speed).
 * - `authHeaders`: ready-to-spread `{ Authorization }` header for that token.
 *
 * Credentials come from env (CONDUIT_EMAIL / CONDUIT_PASSWORD) so CI can inject
 * secrets, falling back to the repo's known demo account for local runs.
 */

import { test as base, request as apiRequest } from '@playwright/test';
import { login, authHeader, type Credentials } from '../helpers/apiClient';

export const CREDENTIALS: Credentials = {
  email: process.env.CONDUIT_EMAIL ?? 'yem@gmail.com',
  password: process.env.CONDUIT_PASSWORD ?? 'password1',
};

const BASE_URL = process.env.CONDUIT_API_URL ?? 'https://conduit-api.bondaracademy.com';

interface ApiFixtures {
  token: string;
  authHeaders: { Authorization: string };
}

interface ApiWorkerFixtures {
  workerToken: string;
}

export const test = base.extend<ApiFixtures, ApiWorkerFixtures>({
  // One login per worker, using a dedicated request context.
  workerToken: [async ({}, use) => {
    const context = await apiRequest.newContext({ baseURL: BASE_URL });
    const token = await login(context, CREDENTIALS);
    await context.dispose();
    await use(token);
  }, { scope: 'worker' }],

  token: async ({ workerToken }, use) => {
    await use(workerToken);
  },

  authHeaders: async ({ token }, use) => {
    await use(authHeader(token));
  },
});

export { expect } from '@playwright/test';
