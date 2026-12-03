import { test, expect } from './fixtures/api.fixture';
import { createArticle, deleteArticle, authHeader } from './helpers/apiClient';

test.describe('@regression comments', () => {
  test('add, list and delete a comment on an article', async ({ request, token }) => {
    const article = await createArticle(request, token);

    try {
      // Add a comment.
      const addRes = await request.post(`/api/articles/${article.slug}/comments`, {
        data: { comment: { body: 'regression comment' } },
        headers: authHeader(token),
      });
      expect(addRes.status()).toBe(200);
      const commentId = (await addRes.json()).comment.id;

      // List comments — the new one is present. This endpoint only returns
      // comments for an authenticated request, so send the auth header.
      const listRes = await request.get(`/api/articles/${article.slug}/comments`, {
        headers: authHeader(token),
      });
      expect(listRes.status()).toBe(200);
      const comments = (await listRes.json()).comments;
      expect(comments.some((c: { id: number }) => c.id === commentId)).toBe(true);

      // Delete the comment.
      const delRes = await request.delete(`/api/articles/${article.slug}/comments/${commentId}`, {
        headers: authHeader(token),
      });
      expect(delRes.status()).toBe(200);
    } finally {
      await deleteArticle(request, token, article.slug);
    }
  });
});
