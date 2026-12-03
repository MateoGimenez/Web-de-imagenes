import { expect, test } from '@playwright/test';
import { becomeCreator, registerAndVerify, uniqueEmail } from '../support/accounts.js';
import { openPhoto, publishPaidPhoto } from '../support/photos.js';

const PRICE = 25;

test('un fotógrafo publica una foto paga y otra persona la compra con coins', async ({
  page,
  request,
}) => {
  test.skip(process.env.E2E_PAYMENTS === 'off', 'Compra con la pasarela de prueba desactivada');
  const title = `Gol del final ${String(Date.now())}`;

  // 1. Fotógrafo: cuenta, perfil y foto paga.
  await registerAndVerify(page, uniqueEmail('fotografo'));
  const handle = await becomeCreator(page, 'Fotógrafo E2E');
  await publishPaidPhoto(page, title, PRICE);

  // 2. Comprador (mismo navegador, otra cuenta).
  await page.context().clearCookies();
  await registerAndVerify(page, uniqueEmail('comprador'));
  const viewer = await openPhoto(page, handle, title);
  await expect(viewer.getByText(/vista previa con marca de agua/i)).toBeVisible();

  // Sin saldo: el diálogo ofrece paquetes. Elegimos el primero que alcanza.
  await viewer.getByRole('button', { name: 'Desbloquear' }).click();
  await page
    .getByRole('button', { name: /te alcanza/ })
    .first()
    .click();

  // 3. Pasarela de prueba: el pago se acredita solo por el webhook firmado.
  await expect(page).toHaveURL(/\/pagos\/prueba\//);
  await page.getByRole('button', { name: 'Aprobar pago' }).click();
  await expect(page.getByText(/se acreditaron/i)).toBeVisible();
  await page.getByRole('link', { name: 'Volver a la foto y desbloquearla' }).click();

  // 4. Desbloqueo y original (URL firmada que vence en minutos).
  await page
    .getByRole('dialog', { name: 'Visor de fotos' })
    .getByRole('button', { name: 'Desbloquear' })
    .click();
  await page.getByRole('button', { name: `Desbloquear por ${String(PRICE)} coins` }).click();
  const unlocked = page.getByRole('dialog', { name: 'Visor de fotos' });
  await expect(unlocked.getByText(/original en calidad completa/i)).toBeVisible();

  const original = unlocked.locator('img[src*="originals/"]');
  await expect(original).toBeVisible();
  const src = await original.getAttribute('src');
  expect(src).toBeTruthy();
  const file = await request.get(new URL(src ?? '', page.url()).toString());
  expect(file.status()).toBe(200);
  expect(file.headers()['content-type']).toMatch(/^image\//);

  // 5. La foto quedó en "Mis fotos".
  await page.goto('/mis-fotos');
  await expect(page.getByText(title).first()).toBeVisible();
});
