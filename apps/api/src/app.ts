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
import { LOCAL_STORAGE_ROUTE, localStorageRouter } from './lib/storage/local-storage.js';
import type { ObjectStorage } from './lib/storage/object-storage.js';
import { csrfProtection } from './middlewares/csrf.js';
import { createErrorHandler, notFoundHandler } from './middlewares/error-handler.js';
import { loadSession } from './middlewares/session.js';
import { createAuthTokenService } from './modules/auth/auth-token.service.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createSessionService } from './modules/auth/session.service.js';
import { unlockRouter } from './modules/coins/unlock.routes.js';
import { createUnlockService } from './modules/coins/unlock.service.js';
import { coinPackagesRouter, walletRouter } from './modules/coins/wallet.routes.js';
import { createWalletService } from './modules/coins/wallet.service.js';
import { creatorRouter } from './modules/creators/creator.routes.js';
import { createCreatorService } from './modules/creators/creator.service.js';
import { createImagesService } from './modules/images/images.service.js';
import {
  myUnlocksRouter,
  publicCreatorsRouter,
  publicImagesRouter,
} from './modules/images/public.routes.js';
import { createPaymentProvider } from './modules/payments/index.js';
import { createPaymentsService } from './modules/payments/payments.service.js';
import { webhooksRouter } from './modules/payments/webhooks.routes.js';
import { healthRouter } from './routes/health.js';

export interface AppDeps {
  config: AppConfig;
  logger: Logger;
  prisma: PrismaClient;
  mailer: Mailer;
  storage: ObjectStorage;
  /** Solo con el driver de disco (desarrollo/tests): sirve los archivos firmados. */
  localStorage?: { directory: string; secret: string };
  /** `fetch` para las APIs de las pasarelas de pago (en tests, una pasarela falsa). */
  fetch?: typeof fetch;
  /** Permite simular la base caída en tests. Por defecto hace `SELECT 1`. */
  checkDatabase?: () => Promise<boolean>;
}

/** Arma la app de Express. Recibe sus dependencias para poder testearla. */
export function createApp(deps: AppDeps): Express {
  const { config, logger, prisma, mailer, storage } = deps;
  const checkDatabase = deps.checkDatabase ?? (() => isDatabaseUp(prisma));

  const sessions = createSessionService({ prisma, sessionTtlMs: config.sessionTtlMs });
  const tokens = createAuthTokenService(prisma);
  const auth = createAuthService({ prisma, mailer, logger, config, sessions, tokens });
  const creators = createCreatorService({
    prisma,
    storage,
    logger,
    config: config.images,
    platformFeePercent: config.coins.platformFeePercent,
  });
  const images = createImagesService({ prisma, storage, logger, config: config.images });
  const wallet = createWalletService(prisma);
  const unlocks = createUnlockService({ prisma, config: config.coins });
  const provider = createPaymentProvider(config.payments, config.appUrl, deps.fetch);
  const payments = createPaymentsService({ prisma, provider, logger, appUrl: config.appUrl });

  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(helmet());
  app.use(cors(buildCorsOptions(config.webOrigins)));
  app.use(pinoHttp({ logger }));
  // Webhooks antes de express.json(): la firma se verifica sobre el cuerpo crudo.
  app.use('/api/webhooks', webhooksRouter({ payments, logger }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.use(loadSession(sessions, config));
  app.use(csrfProtection(config));

  app.use('/api/health', healthRouter({ checkDatabase }));
  app.use('/api/auth', authRouter({ auth, sessions, config }));
  app.use('/api/creator', creatorRouter({ creators, images, config }));
  app.use('/api/creators', publicCreatorsRouter({ creators, images, config }));
  app.use('/api/images', unlockRouter({ unlocks, config }));
  app.use('/api/images', publicImagesRouter({ creators, images, config }));
  app.use('/api/unlocks', myUnlocksRouter({ images }));
  app.use('/api/wallet', walletRouter({ wallet, payments, config }));
  app.use('/api/coin-packages', coinPackagesRouter(payments));
  if (deps.localStorage) app.use(LOCAL_STORAGE_ROUTE, localStorageRouter(deps.localStorage));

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
