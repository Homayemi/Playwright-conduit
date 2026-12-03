import { test, expect } from './fixtures/api.fixture';
import { createArticle, deleteArticle, authHeader, unique } from './helpers/apiClient';

test.describe('@regression articles', () => {
  test('GET /api/articles returns a paginated list', async ({ request }) => {
    const res = await request.get('/api/articles?limit=10&offset=0');

    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.articles)).toBe(true);
    expect(typeof body.articlesCount).toBe('number');
  });

  test('article lifecycle: create -> read -> update -> delete', async ({ request, token }) => {
    const created = await createArticle(request, token, { title: unique('lifecycle') });

    try {
      // Read back by slug.
      const getRes = await request.get(`/api/articles/${created.slug}`);
      expect(getRes.status()).toBe(200);
      expect((await getRes.json()).article.title).toBe(created.title);

      // Update the description.
      const updateRes = await request.put(`/api/articles/${created.slug}`, {
        data: { article: { description: 'updated by regression suite' } },
        headers: authHeader(token),
      });
      expect(updateRes.status()).toBe(200);
      expect((await updateRes.json()).article.description).toBe('updated by regression suite');
    } finally {
      const delRes = await request.delete(`/api/articles/${created.slug}`, { headers: authHeader(token) });
      expect(delRes.status()).toBe(204);
    }
  });

  test('creating an article requires authentication', async ({ request }) => {
    const res = await request.post('/api/articles', {
      data: { article: { title: unique('noauth'), description: 'x', body: 'x', tagList: [] } },
    });

    expect(res.status()).toBe(401);
  });

  test('requesting a non-existent article returns a client error', async ({ request }) => {
    const res = await request.get(`/api/articles/${unique('missing')}`);

    expect(res.ok()).toBeFalsy();
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
  });
});
