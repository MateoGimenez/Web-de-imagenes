import { expect, type Page, test } from '@playwright/test';
import { becomeCreator, registerAndVerify, uniqueEmail } from '../support/accounts.js';
import { payWithMockGateway } from '../support/checkout.js';
import { canUseFixtures, makeAdmin, refundLastOrder } from '../support/fixtures.js';
import { openPhoto, publishPaidPhoto } from '../support/photos.js';

/** Busca los pedidos de un comprador con un estado, desde la sección Pedidos del admin. */
async function filterOrders(page: Page, status: string, buyer: string): Promise<void> {
  await page.getByLabel('Estado').selectOption({ label: status });
  await page.getByRole('searchbox', { name: 'Comprador' }).fill(buyer);
  await page.getByRole('button', { name: 'Buscar' }).click();
}

test('admin de Pedidos: filtra por estado y comprador, y ve la devolución', async ({ page }) => {
  test.skip(process.env.E2E_PAYMENTS === 'off', 'Compra con la pasarela de prueba desactivada');
  // Dos o tres cuentas, fotos procesadas y un pago: más largo que una prueba común.
  test.slow();
  test.skip(!canUseFixtures, 'Necesita la base local para crear el admin y avisar la devolución');
  const title = `Foto para devolver ${String(Date.now())}`;

  // 1. Un fotógrafo publica y un comprador paga el pedido.
  await registerAndVerify(page, uniqueEmail('fotografo'));
  const handle = await becomeCreator(page, 'Fotógrafo E2E');
  await publishPaidPhoto(page, title, 3000);

  await page.context().clearCookies();
  const buyer = uniqueEmail('comprador');
  await registerAndVerify(page, buyer);
  const viewer = await openPhoto(page, handle, title);
  await viewer.getByRole('button', { name: 'Comprar ahora' }).click();
  await payWithMockGateway(page);

  // 2. Admin: el pedido aparece como pagado; entre los devueltos todavía no está.
  await page.context().clearCookies();
  const admin = uniqueEmail('admin');
  await registerAndVerify(page, admin);
  makeAdmin(admin);
  await page.goto('/admin?seccion=pedidos');

  await filterOrders(page, 'Pagado', buyer);
  await expect(page).toHaveURL(/estado=PAID/);
  await expect(page).toHaveURL(/comprador=/);
  const row = page.getByRole('listitem').filter({ hasText: buyer });
  await expect(row).toBeVisible();
  await expect(row.getByText('Pagado', { exact: true })).toBeVisible();
  await expect(row.getByText('1 foto')).toBeVisible();

  await filterOrders(page, 'Devuelto', buyer);
  await expect(page.getByText('No hay pedidos')).toBeVisible();

  // 3. La pasarela avisa la devolución: el pedido pasa a "Devuelto".
  refundLastOrder(buyer);
  await page.reload();
  // El enlace con los filtros se puede compartir: al abrirlo, siguen puestos.
  await expect(page.getByLabel('Estado')).toHaveValue('REFUNDED');
  await expect(page.getByRole('searchbox', { name: 'Comprador' })).toHaveValue(buyer);
  await expect(row.getByText('Devuelto', { exact: true })).toBeVisible();
});
