import cors, { type CorsOptions } from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { Env } from './config/env.js';
import type { Logger } from './lib/logger.js';
import { createErrorHandler, notFoundHandler } from './middlewares/error-handler.js';
import { healthRouter } from './routes/health.js';

export interface AppDeps {
  env: Pick<Env, 'WEB_ORIGINS'>;
  logger: Logger;
  checkDatabase: () => Promise<boolean>;
}

/** Arma la app de Express. Recibe sus dependencias para poder testearla sin base de datos. */
export function createApp({ env, logger, checkDatabase }: AppDeps): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors(buildCorsOptions(env.WEB_ORIGINS)));
  app.use(express.json({ limit: '100kb' }));
  app.use(pinoHttp({ logger }));

  app.use('/api/health', healthRouter({ checkDatabase }));

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return app;
}

/** CORS cerrado: solo los orígenes de la lista blanca reciben cabeceras CORS. */
function buildCorsOptions(allowedOrigins: readonly string[]): CorsOptions {
  const allowed = new Set(allowedOrigins);
  return {
    origin: (origin, callback) => {
      // Sin cabecera Origin = misma web o herramienta de servidor (curl): no aplica CORS.
      callback(null, origin === undefined || allowed.has(origin));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    maxAge: 600,
  };
}
