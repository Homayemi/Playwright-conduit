import { test, expect } from './fixtures/api.fixture';

test.describe('@regression tags', () => {
  test('GET /api/tags returns a list of tags', async ({ request }) => {
    const res = await request.get('/api/tags');

    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.tags)).toBe(true);
  });
});
