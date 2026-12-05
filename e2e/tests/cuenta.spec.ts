import { expect, test } from '@playwright/test';
import { logIn, PASSWORD, registerAndVerify, uniqueEmail } from '../support/accounts.js';

const NEW_PASSWORD = 'otra-clave-segura-456';

test('Mi cuenta: cambiar la contraseña cierra las otras sesiones y se pueden cerrar a mano', async ({
  page,
  browser,
}) => {
  const email = uniqueEmail('cuenta');
  await registerAndVerify(page, email);

  // Segundo dispositivo: otro navegador con la misma cuenta.
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await logIn(other, email);

  // Contraseña y sesiones viven en la pestaña "Datos" de Mi cuenta.
  await page.goto('/cuenta?seccion=datos');
  const sessions = page.getByRole('region', { name: 'Sesiones abiertas' });
  await expect(sessions.getByRole('listitem')).toHaveCount(2);
  await expect(sessions.getByText('Este dispositivo')).toBeVisible();

  // Contraseña actual equivocada: no cambia nada.
  const passwordForm = page.getByRole('region', { name: 'Contraseña', exact: true });
  await passwordForm.getByLabel('Contraseña actual').fill('no-es-la-clave-1');
  await passwordForm.getByLabel('Contraseña nueva').fill(NEW_PASSWORD);
  await passwordForm.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(passwordForm.getByText('La contraseña actual no es correcta')).toBeVisible();

  // Bien: cambia y cierra la sesión del otro dispositivo (este sigue adentro).
  await passwordForm.getByLabel('Contraseña actual').fill(PASSWORD);
  await passwordForm.getByLabel('Contraseña nueva').fill(NEW_PASSWORD);
  await passwordForm.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(passwordForm.getByText(/cerramos tus sesiones en los otros/i)).toBeVisible();
  await expect(sessions.getByRole('listitem')).toHaveCount(1);

  await other.goto('/cuenta');
  await expect(other).toHaveURL(/\/ingresar/);

  // La contraseña vieja ya no sirve; la nueva sí.
  await other.getByLabel('Email').fill(email);
  await other.getByLabel('Contraseña').fill(PASSWORD);
  await other.getByRole('button', { name: 'Ingresar' }).click();
  await expect(other.getByText('Email o contraseña incorrectos')).toBeVisible();
  await logIn(other, email, NEW_PASSWORD);

  // Cerrar esa sesión desde este dispositivo.
  await page.reload();
  await expect(sessions.getByRole('listitem')).toHaveCount(2);
  await sessions.getByRole('button', { name: /^Cerrar la sesión de / }).click();
  await expect(sessions.getByRole('listitem')).toHaveCount(1);
  await other.goto('/cuenta');
  await expect(other).toHaveURL(/\/ingresar/);

  // "Cerrar las otras sesiones" de una vez.
  await logIn(other, email, NEW_PASSWORD);
  await page.reload();
  await page.getByRole('button', { name: 'Cerrar las otras sesiones' }).click();
  await expect(page.getByText('Cerramos 1 sesión.')).toBeVisible();
  await expect(sessions.getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Cerrar las otras sesiones' })).toBeHidden();

  await otherContext.close();
});
