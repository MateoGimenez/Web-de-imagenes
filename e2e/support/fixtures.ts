import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '../..');

/**
 * Datos que no se pueden crear desde la web (un admin, un aviso de devolución de la pasarela).
 * Corre `pnpm --filter @app/api e2e:fixtures`, que usa la base local: solo sirve contra el
 * entorno de desarrollo o el de CI, no contra un stack remoto (E2E_BASE_URL).
 */
export const canUseFixtures = !process.env.E2E_BASE_URL;

const API_DIR = path.join(ROOT, 'apps/api');

function runFixture(...args: string[]): void {
  // Igual que `pnpm --filter @app/api e2e:fixtures`, pero lanzando tsx con el mismo Node:
  // `pnpm` en Windows es un .cmd y execFileSync no lo encuentra.
  const tsxCli = createRequire(path.join(API_DIR, 'package.json')).resolve('tsx/cli');
  execFileSync(
    process.execPath,
    [tsxCli, '--env-file-if-exists=../../.env', 'src/scripts/e2e-fixtures.ts', ...args],
    {
      cwd: API_DIR,
      stdio: ['ignore', 'ignore', 'inherit'],
      // Como el servidor de las pruebas: la pasarela de prueba, diga lo que diga el .env.
      env: { ...process.env, PAYMENT_PROVIDER: 'mock' },
    },
  );
}

/** Convierte la cuenta en administradora (como el script admin:promote del servidor). */
export function makeAdmin(email: string): void {
  runFixture('admin', email);
}

/** La pasarela de prueba avisa la devolución total del último pedido pagado. */
export function refundLastOrder(email: string): void {
  runFixture('devolucion', email);
}
