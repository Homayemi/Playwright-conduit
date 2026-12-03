/**
 * Thin API helpers for the Conduit regression suite.
 *
 * All calls use relative paths against the `baseURL` configured in
 * playwright.api.config.ts, so the suite can be pointed at a different
 * environment with CONDUIT_API_URL without touching the tests.
 */

import type { APIRequestContext } from '@playwright/test';

export interface Credentials {
  email: string;
  password: string;
}

export interface Article {
  slug: string;
  title: string;
  description: string;
  body: string;
  favorited: boolean;
  favoritesCount: number;
}

/** Bearer header Conduit expects: `Token <jwt>`. */
export function authHeader(token: string): { Authorization: string } {
  return { Authorization: `Token ${token}` };
}

/** A collision-free string so parallel tests never clash on article slugs. */
export function unique(prefix = 'reg'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

/** Log in and return the auth token. Throws on any non-2xx (setup failure). */
export async function login(request: APIRequestContext, creds: Credentials): Promise<string> {
  const res = await request.post('/api/users/login', { data: { user: creds } });
  if (!res.ok())
    throw new Error(`Login failed (${res.status()}): ${await res.text()}`);
  const body = await res.json();
  return body.user.token as string;
}

/** Create an article and return it (including its slug). Throws on failure. */
export async function createArticle(
  request: APIRequestContext,
  token: string,
  overrides: Partial<Pick<Article, 'title' | 'description' | 'body'>> = {},
): Promise<Article> {
  const article = {
    title: unique('article'),
    description: 'regression-suite article',
    body: 'Created by the API regression suite.',
    tagList: ['regression'],
    ...overrides,
  };
  const res = await request.post('/api/articles', { data: { article }, headers: authHeader(token) });
  if (res.status() !== 201)
    throw new Error(`Create article failed (${res.status()}): ${await res.text()}`);
  return (await res.json()).article as Article;
}

/** Best-effort cleanup: delete an article by slug. Never throws. */
export async function deleteArticle(
  request: APIRequestContext,
  token: string,
  slug: string,
): Promise<void> {
  try {
    await request.delete(`/api/articles/${slug}`, { headers: authHeader(token) });
  } catch {
    // Swallow cleanup errors so they don't mask the test's own result.
  }
}
