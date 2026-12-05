import { expect, test } from '@playwright/test';
import { becomeCreator, registerAndVerify, uniqueEmail } from '../support/accounts.js';
import {
  collectPageErrors,
  expectImageLoaded,
  openPhoto,
  publishPaidPhoto,
} from '../support/photos.js';

test('un fotógrafo publica una foto paga: el público ve solo la vista previa', async ({ page }) => {
  const title = `Festejo ${String(Date.now())}`;
  const problems = collectPageErrors(page);

  await registerAndVerify(page, uniqueEmail('fotografo'));
  const handle = await becomeCreator(page, 'Fotógrafo E2E');
  await publishPaidPhoto(page, title, 2000);

  // El dueño ve su original (URL firmada del bucket).
  const own = await openPhoto(page, handle, title);
  await expectImageLoaded(own.locator('img[src*="originals/"]'));

  // Un visitante sin cuenta: vista previa con marca de agua, nunca el original.
  await page.context().clearCookies();
  const viewer = await openPhoto(page, handle, title);
  await expect(viewer.getByText(/vista previa con marca de agua/i)).toBeVisible();
  await expectImageLoaded(viewer.locator('img[src*="previews/"]').first());
  await expect(viewer.locator('img[src*="originals/"]')).toHaveCount(0);

  // Puede comprarla: el carrito pide ingresar recién al momento de pagar.
  await viewer.getByRole('button', { name: 'Comprar ahora' }).click();
  await expect(
    page
      .getByRole('dialog', { name: 'Carrito' })
      .getByRole('link', { name: 'Ingresar para pagar' }),
  ).toBeVisible();

  // El 401 de /api/auth/me sin sesión es esperado; cualquier otro error, no.
  expect(problems.filter((text) => !text.includes('401'))).toEqual([]);
});
