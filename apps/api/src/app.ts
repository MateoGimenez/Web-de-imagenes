import cookieParser from 'cookie-parser';
import cors, { type CorsOptions } from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { AppConfig } from './config/app-config.js';
import type { PrismaClient } from './generated/prisma/client.js';
import type { Logger } from './lib/logger.js';
import type { Mailer } from './lib/mailer.js';
import { isDatabaseUp } from './lib/prisma.js';
import { csrfProtection } from './middlewares/csrf.js';
import { createErrorHandler, notFoundHandler } from './middlewares/error-handler.js';
import { loadSession } from './middlewares/session.js';
import { createAuthTokenService } from './modules/auth/auth-token.service.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createSessionService } from './modules/auth/session.service.js';
import { creatorRouter } from './modules/creators/creator.routes.js';
import { createCreatorService } from './modules/creators/creator.service.js';
import { healthRouter } from './routes/health.js';

export interface AppDeps {
  config: AppConfig;
  logger: Logger;
  prisma: PrismaClient;
  mailer: Mailer;
  /** Permite simular la base caída en tests. Por defecto hace `SELECT 1`. */
  checkDatabase?: () => Promise<boolean>;
}

/** Arma la app de Express. Recibe sus dependencias para poder testearla. */
export function createApp(deps: AppDeps): Express {
  const { config, logger, prisma, mailer } = deps;
  const checkDatabase = deps.checkDatabase ?? (() => isDatabaseUp(prisma));

  const sessions = createSessionService({ prisma, sessionTtlMs: config.sessionTtlMs });
  const tokens = createAuthTokenService(prisma);
  const auth = createAuthService({ prisma, mailer, logger, config, sessions, tokens });
  const creators = createCreatorService(prisma);

  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(helmet());
  app.use(cors(buildCorsOptions(config.webOrigins)));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(pinoHttp({ logger }));

  app.use(loadSession(sessions, config));
  app.use(csrfProtection(config));

  app.use('/api/health', healthRouter({ checkDatabase }));
  app.use('/api/auth', authRouter({ auth, sessions, config }));
  app.use('/api/creator', creatorRouter(creators));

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
    allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
    maxAge: 600,
  };
}
