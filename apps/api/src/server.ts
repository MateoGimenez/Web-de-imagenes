import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createLogger } from './lib/logger.js';
import { createPrismaClient, isDatabaseUp } from './lib/prisma.js';

const env = loadEnv();
const logger = createLogger(env);
const prisma = createPrismaClient(env.DATABASE_URL);

const app = createApp({ env, logger, checkDatabase: () => isDatabaseUp(prisma) });

const server = app.listen(env.API_PORT, () => {
  logger.info(`API escuchando en http://localhost:${env.API_PORT}`);
});

/** Cierre ordenado: deja de aceptar conexiones, termina las pendientes y cierra la base. */
function shutdown(signal: string): void {
  logger.info(`${signal} recibido, cerrando…`);
  server.close(() => {
    void prisma.$disconnect().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => {
  shutdown('SIGTERM');
});
process.on('SIGINT', () => {
  shutdown('SIGINT');
});
