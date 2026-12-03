/**
 * Se ejecuta una vez antes de todos los tests:
 * recrea la base de TEST desde cero y le aplica las migraciones.
 * Por seguridad, solo acepta bases cuyo nombre termina en `_test`.
 */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { config } from 'dotenv';
import pg from 'pg';

export default async function globalSetup(): Promise<void> {
  config({ path: '../../.env', quiet: true });
  const testUrl = process.env.TEST_DATABASE_URL;
  if (!testUrl) throw new Error('Falta TEST_DATABASE_URL (ver .env.example)');

  const url = new URL(testUrl);
  const dbName = url.pathname.slice(1);
  if (!/^[a-z0-9_]+_test$/.test(dbName)) {
    throw new Error(
      `TEST_DATABASE_URL debe apuntar a una base que termine en "_test" (es "${dbName}")`,
    );
  }

  // Conexión a la base de mantenimiento para poder borrar y crear la de test.
  const adminUrl = new URL(testUrl);
  adminUrl.pathname = '/postgres';
  adminUrl.search = '';
  const client = new pg.Client({ connectionString: adminUrl.toString() });
  await client.connect();
  try {
    await client.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
    await client.query(`CREATE DATABASE "${dbName}"`);
  } finally {
    await client.end();
  }

  // El CLI de Prisma con el mismo Node: `pnpm` en Windows es un .cmd y execFileSync no lo encuentra.
  const prismaCli = createRequire(import.meta.url).resolve('prisma/build/index.js');
  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: 'pipe',
  });
}
