import { expect, test } from '@playwright/test';
import { becomeCreator, registerAndVerify, uniqueEmail } from '../support/accounts.js';
import { cartIsland, payWithMockGateway } from '../support/checkout.js';
import { openPhoto, publishPaidPhoto } from '../support/photos.js';

test('un fotógrafo publica fotos pagas y otra persona las compra con el carrito', async ({
  page,
  request,
}) => {
  test.skip(process.env.E2E_PAYMENTS === 'off', 'Compra con la pasarela de prueba desactivada');
  // Dos o tres cuentas, fotos procesadas y un pago: más largo que una prueba común.
  test.slow();
  const stamp = String(Date.now());
  const first = `Gol del final ${stamp}`;
  const second = `Festejo en la tribuna ${stamp}`;

  // 1. Fotógrafo: cuenta, perfil y dos fotos con precio propio.
  await registerAndVerify(page, uniqueEmail('fotografo'));
  const handle = await becomeCreator(page, 'Fotógrafo E2E');
  await publishPaidPhoto(page, first, 2500);
  await publishPaidPhoto(page, second, 1800);

  // 2. Comprador (mismo navegador, otra cuenta): vista previa con marca de agua.
  await page.context().clearCookies();
  await registerAndVerify(page, uniqueEmail('comprador'));
  let viewer = await openPhoto(page, handle, first);
  await expect(viewer.getByText(/vista previa con marca de agua/i)).toBeVisible();
  await expect(viewer.locator('img[src*="originals/"]')).toHaveCount(0);

  // 3. Una al carrito desde el visor; la otra con "Comprar ahora", que abre el panel de pago.
  await viewer.getByRole('button', { name: 'Agregar al carrito' }).click();
  await expect(viewer.getByRole('button', { name: 'En el carrito' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  const island = cartIsland(page);
  await expect(island.getByRole('button', { name: /Ver carrito/ })).toBeVisible();
  await expect(island).toContainText('1 foto');

  viewer = await openPhoto(page, handle, second);
  await viewer.getByRole('button', { name: 'Comprar ahora' }).click();
  const panel = page.getByRole('dialog', { name: 'Carrito' });
  await expect(panel).toBeVisible();
  await expect(panel.getByText(first)).toBeVisible();
  await expect(panel.getByText(second)).toBeVisible();

  // 4. Pasarela de prueba: el pedido se paga solo por el webhook firmado.
  await payWithMockGateway(page);
  await expect(page.getByRole('region', { name: 'Carrito' })).toBeHidden();

  // 5. Descarga del original desde el resultado (URL firmada que vence en minutos).
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: `Descargar original de ${first}` }).click();
  const popup = await popupPromise;
  await expect(popup).toHaveURL(/originals\//);
  const file = await request.get(popup.url());
  expect(file.status()).toBe(200);
  expect(file.headers()['content-type']).toMatch(/^image\//);
  await popup.close();

  // 6. Las dos quedaron en "Mis fotos" (Mi cuenta) y se bajan desde ahí.
  await page.getByRole('link', { name: 'Ir a Mis fotos' }).click();
  await expect(page).toHaveURL(/\/cuenta/);
  await expect(page.getByText(first).first()).toBeVisible();
  await expect(page.getByText(second).first()).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: `Descargar el original de ${second}` }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/festejo-en-la-tribuna.*\.jpg$/);

  // 7. Ya son suyas: el visor muestra el original y no ofrece comprarlas de nuevo.
  viewer = await openPhoto(page, handle, first);
  await expect(viewer.getByText(/original en calidad completa/i)).toBeVisible();
  await expect(viewer.getByRole('button', { name: 'Comprar ahora' })).toHaveCount(0);
});
