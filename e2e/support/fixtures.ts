import { execFileSync } from 'node:child_process';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '../..');

/**
 * Datos que no se pueden crear desde la web (un admin, un aviso de devolución de la pasarela).
 * Corre `pnpm --filter @app/api e2e:fixtures`, que usa la base local: solo sirve contra el
 * entorno de desarrollo o el de CI, no contra un stack remoto (E2E_BASE_URL).
 */
export const canUseFixtures = !process.env.E2E_BASE_URL;

function runFixture(...args: string[]): void {
  execFileSync('pnpm', ['--filter', '@app/api', '--silent', 'e2e:fixtures', ...args], {
    cwd: ROOT,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}

/** Convierte la cuenta en administradora (como el script admin:promote del servidor). */
export function makeAdmin(email: string): void {
  runFixture('admin', email);
}

/** La pasarela de prueba avisa una devolución parcial de la última compra acreditada. */
export function partialRefund(email: string, refundedCents: number): void {
  runFixture('devolucion-parcial', email, String(refundedCents));
}
