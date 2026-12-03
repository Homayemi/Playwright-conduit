import { test, expect } from './fixtures/api.fixture';
import { createArticle, deleteArticle, authHeader } from './helpers/apiClient';

test.describe('@regression favorites', () => {
  test('favorite and unfavorite an article updates its count', async ({ request, token }) => {
    const article = await createArticle(request, token);

    try {
      // Favorite.
      const favRes = await request.post(`/api/articles/${article.slug}/favorite`, {
        headers: authHeader(token),
      });
      expect(favRes.status()).toBe(200);
      const favorited = (await favRes.json()).article;
      expect(favorited.favorited).toBe(true);
      expect(favorited.favoritesCount).toBe(1);

      // Unfavorite.
      const unfavRes = await request.delete(`/api/articles/${article.slug}/favorite`, {
        headers: authHeader(token),
      });
      expect(unfavRes.status()).toBe(200);
      const unfavorited = (await unfavRes.json()).article;
      expect(unfavorited.favorited).toBe(false);
      expect(unfavorited.favoritesCount).toBe(0);
    } finally {
      await deleteArticle(request, token, article.slug);
    }
  });
});
