/**
 * Corre la limpieza periódica una vez y termina. Para usar con un cron externo
 * (con MAINTENANCE_INTERVAL_MINUTES=0 en la API):
 *   desarrollo:  pnpm --filter @app/api maintenance
 *   producción:  node dist/maintenance.js
 */
import { buildAppConfig } from '../config/app-config.js';
import { loadEnv } from '../config/env.js';
import { createLogger } from '../lib/logger.js';
import { createPrismaClient } from '../lib/prisma.js';
import { createMaintenanceService } from '../modules/maintenance/maintenance.service.js';

const env = loadEnv();
const logger = createLogger(env);
const prisma = createPrismaClient(env.DATABASE_URL);
try {
  const maintenance = createMaintenanceService({
    prisma,
    logger,
    config: buildAppConfig(env).maintenance,
  });
  await maintenance.runOnce();
} finally {
  await prisma.$disconnect();
}
