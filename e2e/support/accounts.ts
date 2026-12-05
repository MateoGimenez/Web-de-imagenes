import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { linkFromLatestEmail } from './mail.js';

export const PASSWORD = 'clave-segura-e2e-123';

/** Email único por prueba (las pruebas corren en paralelo y la base no se limpia). */
export function uniqueEmail(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8)}@e2e.test`;
}

/** Crea la cuenta desde la web, abre el enlace del email y queda con la sesión iniciada. */
export async function registerAndVerify(page: Page, email: string): Promise<void> {
  await page.goto('/registro');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  // Registrar hashea la contraseña y manda el email antes de responder: con varias pruebas en
  // paralelo puede tardar más que la espera por defecto.
  await expect(page.getByText(/te enviamos un enlace/i)).toBeVisible({ timeout: 20_000 });

  await page.goto(await linkFromLatestEmail(email, '/verificar-email'));
  await expect(page.getByText(/email quedó confirmado/i)).toBeVisible();

  await logIn(page, email);
}

/** Inicia sesión desde la web y espera a salir de la pantalla de ingreso. */
export async function logIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.goto('/ingresar');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  // Verificar la contraseña es lento a propósito: con pruebas en paralelo tarda unos segundos.
  await expect(page).not.toHaveURL(/\/ingresar/, { timeout: 20_000 });
}

/**
 * Activa el perfil de fotógrafo desde la pestaña "Datos" de Mi cuenta (aparece porque las
 * pruebas corren con CREATOR_SIGNUP=open). Devuelve el usuario público (handle).
 */
export async function becomeCreator(page: Page, name: string): Promise<string> {
  const handle = `e2e${randomUUID().replaceAll('-', '').slice(0, 10)}`;
  await page.goto('/cuenta?seccion=datos');
  await page.getByLabel('Nombre público').fill(name);
  await page.getByLabel('Usuario').fill(handle);
  await page.getByRole('button', { name: 'Activar perfil de fotógrafo' }).click();
  await expect(page.getByRole('link', { name: 'Ir al panel' })).toBeVisible();
  return handle;
}
