import path from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';

const PHOTO = path.join(import.meta.dirname, '../fixtures/foto.jpg');

/** El fotógrafo sube una foto con precio propio (en pesos) desde su panel. */
export async function publishPaidPhoto(page: Page, title: string, pesos: number): Promise<void> {
  await page.goto('/creador');
  await page.locator('input[type="file"]').setInputFiles(PHOTO);
  await page.getByLabel('Título').fill(title);
  await page
    .getByRole('group', { name: 'Precio' })
    .getByText('Precio propio', { exact: true })
    .click();
  await page.getByLabel('Precio de esta foto (en pesos)').fill(String(pesos));
  await page.getByRole('button', { name: 'Publicar foto' }).click();
  await expect(page.getByText(`“${title}” ya está publicada.`)).toBeVisible();
}

/** Abre la foto en el visor desde el perfil público y devuelve el visor. */
export async function openPhoto(page: Page, handle: string, title: string): Promise<Locator> {
  await page.goto(`/c/${handle}`);
  // La miniatura se llama "Ver foto N: título, …" (el + del carrito es otro botón).
  await page
    .getByRole('button', { name: new RegExp(`^Ver foto .*${title}`) })
    .first()
    .click();
  const viewer = page.getByRole('dialog', { name: 'Visor de fotos' });
  await expect(viewer).toBeVisible();
  return viewer;
}

/** Espera a que una imagen termine de cargar de verdad (no solo que exista la etiqueta). */
export async function expectImageLoaded(image: Locator): Promise<void> {
  await expect(image).toBeVisible();
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);
}

/** Junta errores de consola y de la página (incluye violaciones de CSP). */
export function collectPageErrors(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  return problems;
}
