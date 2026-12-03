import { expect, test } from '@playwright/test';
import { collectPageErrors } from '../support/photos.js';

/** Reglas que valen en cualquier entorno, sin cuentas. */

test('sin sesión no se puede pedir el original de ninguna foto', async ({ request }) => {
  const res = await request.get('/api/images/00000000-0000-4000-8000-000000000000/original');
  expect([401, 404]).toContain(res.status());
  const body = (await res.json()) as { error?: { code?: string } };
  expect(body.error?.code).toBeTruthy();
});

test('las escrituras sin token CSRF se rechazan', async ({ request }) => {
  const res = await request.post('/api/auth/login', {
    data: { email: 'alguien@e2e.test', password: 'una-clave-cualquiera' },
  });
  expect(res.status()).toBe(403);
});

test('la web carga sin errores de consola ni violaciones de CSP', async ({ page }) => {
  const problems = collectPageErrors(page);
  await page.goto('/');
  await expect(page.getByRole('banner')).toBeVisible();
  expect(problems).toEqual([]);
});
