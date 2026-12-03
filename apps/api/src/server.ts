import { createApp } from './app.js';
import { buildAppConfig } from './config/app-config.js';
import { loadEnv } from './config/env.js';
import { createErrorReporter } from './lib/error-reporter.js';
import { createLogger } from './lib/logger.js';
import { createMailer } from './lib/mailer.js';
import { createPrismaClient } from './lib/prisma.js';
import { stackTranslatorFromDir } from './lib/source-maps.js';
import { createStorageFromEnv } from './lib/storage/index.js';
import { createPreviewCdnFromEnv } from './lib/storage/preview-cdn.js';
import { createPreviewCdnService } from './modules/images/preview-cdn.service.js';
import { createMaintenanceService } from './modules/maintenance/maintenance.service.js';

const env = loadEnv();
const logger = createLogger(env);
const prisma = createPrismaClient(env.DATABASE_URL);
const mailer = createMailer(env, logger);
const storage = createStorageFromEnv(env);
const previewCdn = createPreviewCdnFromEnv(env);
const errorReporter = await createErrorReporter(
  {
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV,
    release: env.APP_RELEASE,
  },
  logger,
);

const config = buildAppConfig(env);
const app = createApp({
  config,
  logger,
  prisma,
  mailer,
  storage,
  ...(previewCdn && { previewCdn }),
  errorReporter,
  stackTranslator: stackTranslatorFromDir(env.WEB_SOURCEMAPS_DIR, logger),
  ...(env.STORAGE_DRIVER === 'local' && {
    localStorage: { directory: env.STORAGE_LOCAL_DIR, secret: env.SESSION_SECRET },
  }),
});

// Limpieza periódica (sesiones, tokens, rate limits, compras abandonadas y CDN).
const stopMaintenance = createMaintenanceService({
  prisma,
  logger,
  config: config.maintenance,
  reporter: errorReporter,
  previewCdn: createPreviewCdnService({ prisma, storage, cdn: previewCdn, logger }),
}).schedule();

// Express 5 llama a este callback también si no se pudo escuchar (p. ej. puerto ocupado).
const server = app.listen(env.API_PORT, (error?: Error) => {
  if (error) {
    logger.fatal({ err: error }, `No se pudo escuchar en el puerto ${env.API_PORT}`);
    // Sale con error después de que el logger (transporte en otro hilo) escriba el mensaje.
    logger.flush(() => process.exit(1));
    return;
  }
  logger.info(`API escuchando en http://localhost:${env.API_PORT}`);
});

/** Cierre ordenado: deja de aceptar conexiones, termina las pendientes y cierra la base. */
function shutdown(signal: string): void {
  logger.info(`${signal} recibido, cerrando…`);
  stopMaintenance();
  server.close(() => {
    void Promise.allSettled([prisma.$disconnect(), errorReporter.flush()]).finally(() =>
      process.exit(0),
    );
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => {
  shutdown('SIGTERM');
});
process.on('SIGINT', () => {
  shutdown('SIGINT');
});

// Una promesa rechazada que nadie atrapó: se registra y se reporta, pero la API sigue.
process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Promesa rechazada sin manejar');
  errorReporter.capture(reason, { tags: { origen: 'proceso' } });
});

// Un error que rompió el proceso: se reporta y se sale (Docker la vuelve a levantar).
process.on('uncaughtException', (error) => {
  logger.fatal({ err: error }, 'Error fatal, la API se reinicia');
  errorReporter.capture(error, { tags: { origen: 'proceso' } });
  void errorReporter.flush().finally(() => process.exit(1));
});
