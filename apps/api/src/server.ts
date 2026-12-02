import { createApp } from './app.js';
import { buildAppConfig } from './config/app-config.js';
import { loadEnv } from './config/env.js';
import { createLogger } from './lib/logger.js';
import { createMailer } from './lib/mailer.js';
import { createPrismaClient } from './lib/prisma.js';
import { createStorageFromEnv } from './lib/storage/index.js';

const env = loadEnv();
const logger = createLogger(env);
const prisma = createPrismaClient(env.DATABASE_URL);
const mailer = createMailer(env, logger);
const storage = createStorageFromEnv(env);

const app = createApp({
  config: buildAppConfig(env),
  logger,
  prisma,
  mailer,
  storage,
  ...(env.STORAGE_DRIVER === 'local' && {
    localStorage: { directory: env.STORAGE_LOCAL_DIR, secret: env.SESSION_SECRET },
  }),
});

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
