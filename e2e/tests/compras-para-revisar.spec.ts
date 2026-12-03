import { expect, type Page, test } from '@playwright/test';
import { registerAndVerify, uniqueEmail } from '../support/accounts.js';
import { canUseFixtures, makeAdmin, partialRefund } from '../support/fixtures.js';

/** Compra el primer paquete con la pasarela de prueba y espera que se acredite. */
async function buyFirstPackage(page: Page): Promise<void> {
  await page.goto('/billetera');
  await page
    .getByRole('button', { name: /^Comprar / })
    .first()
    .click();
  await expect(page).toHaveURL(/\/pagos\/prueba\//);
  await page.getByRole('button', { name: 'Aprobar pago' }).click();
  await expect(page.getByText(/se acreditaron/i)).toBeVisible();
}

test('panel de compras: el filtro "Para revisar" muestra la devolución parcial', async ({
  page,
}) => {
  test.skip(process.env.E2E_PAYMENTS === 'off', 'Compra con la pasarela de prueba desactivada');
  test.skip(!canUseFixtures, 'Necesita la base local para crear el admin');

  // 1. Un comprador paga y la pasarela avisa después una devolución parcial de $1,50.
  const buyer = uniqueEmail('parcial');
  await registerAndVerify(page, buyer);
  await buyFirstPackage(page);
  partialRefund(buyer, 150);

  // 2. Admin: el filtro "Para revisar: devolución parcial" la encuentra.
  await page.context().clearCookies();
  const admin = uniqueEmail('admin');
  await registerAndVerify(page, admin);
  makeAdmin(admin);
  await page.goto('/admin?seccion=compras');

  await page.getByLabel('Estado').selectOption({ label: 'Para revisar: devolución parcial' });
  await expect(page).toHaveURL(/revisar=devolucion-parcial/);
  await page.getByRole('searchbox', { name: 'Comprador' }).fill(buyer);
  await page.getByRole('button', { name: 'Buscar' }).click();
  const row = page.getByRole('listitem').filter({ hasText: buyer });
  await expect(row).toBeVisible();
  await expect(row.getByText(/Devolución parcial de/)).toBeVisible();

  // El enlace con el filtro se puede compartir: al abrirlo, el filtro sigue puesto.
  await page.reload();
  await expect(page.getByLabel('Estado')).toHaveValue('partial_refund');

  // Otro caso "para revisar" sin coincidencias muestra su mensaje.
  await page.getByLabel('Estado').selectOption({ label: 'Para revisar: contracargo ganado' });
  await expect(page).toHaveURL(/revisar=contracargo-ganado/);
  await page.getByRole('searchbox', { name: 'Comprador' }).fill(buyer);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(page.getByText('No hay contracargos ganados.')).toBeVisible();
});
