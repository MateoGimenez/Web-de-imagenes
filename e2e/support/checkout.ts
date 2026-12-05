import { expect, type Locator, type Page } from '@playwright/test';

/** La isla del carrito (abajo al centro); expandida es el panel de pago. */
export function cartIsland(page: Page): Locator {
  return page
    .getByRole('region', { name: 'Carrito' })
    .or(page.getByRole('dialog', { name: 'Carrito' }));
}

/**
 * Desde el panel del carrito abierto: paga con la pasarela de prueba (PAYMENT_PROVIDER=mock),
 * que reemplaza a Mercado Pago, y espera el resultado acreditado por el webhook firmado.
 */
export async function payWithMockGateway(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^Pagar con Mercado Pago · / }).click();
  await expect(page).toHaveURL(/\/pagos\/prueba\//);
  await page.getByRole('button', { name: /^Aprobar pago de / }).click();
  await expect(page).toHaveURL(/\/pagos\/resultado\//);
  await expect(page.getByRole('heading', { name: '¡Listo, son tuyas!' })).toBeVisible();
}
