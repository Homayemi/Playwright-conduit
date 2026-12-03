import { test, expect, CREDENTIALS } from './fixtures/api.fixture';

test.describe('@regression auth', () => {
  test('login with valid credentials returns a token', async ({ request }) => {
    const res = await request.post('/api/users/login', { data: { user: CREDENTIALS } });

    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.user.email).toBe(CREDENTIALS.email);
    expect(typeof body.user.token).toBe('string');
    expect(body.user.token.length).toBeGreaterThan(0);
  });

  test('login with an invalid password is rejected', async ({ request }) => {
    const res = await request.post('/api/users/login', {
      data: { user: { email: CREDENTIALS.email, password: 'definitely-wrong-password' } },
    });

    expect(res.ok(), 'bad credentials must not succeed').toBeFalsy();
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
  });

  test('current user endpoint returns the authenticated user', async ({ request, authHeaders }) => {
    const res = await request.get('/api/user', { headers: authHeaders });

    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.user.email).toBe(CREDENTIALS.email);
  });

  test('current user endpoint requires authentication', async ({ request }) => {
    const res = await request.get('/api/user');

    expect(res.status()).toBe(401);
  });
});
