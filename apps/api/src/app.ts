import cookieParser from 'cookie-parser';
import cors, { type CorsOptions } from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { AppConfig } from './config/app-config.js';
import type { PrismaClient } from './generated/prisma/client.js';
import type { ErrorReporter } from './lib/error-reporter.js';
import type { Logger } from './lib/logger.js';
import type { Mailer } from './lib/mailer.js';
import { noopErrorReporter } from './lib/error-reporter.js';
import { noopStackTranslator, type StackTranslator } from './lib/source-maps.js';
import { isDatabaseUp } from './lib/prisma.js';
import { LOCAL_STORAGE_ROUTE, localStorageRouter } from './lib/storage/local-storage.js';
import type { ObjectStorage } from './lib/storage/object-storage.js';
import type { PreviewCdn } from './lib/storage/preview-cdn.js';
import { csrfProtection } from './middlewares/csrf.js';
import { createRateLimiters, type RateLimitStoreFactory } from './middlewares/rate-limit.js';
import { PostgresRateLimitStore } from './middlewares/rate-limit-store.js';
import { createErrorHandler, notFoundHandler } from './middlewares/error-handler.js';
import { loadSession } from './middlewares/session.js';
import { createAuthTokenService } from './modules/auth/auth-token.service.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { createAdminService } from './modules/admin/admin.service.js';
import { createModerationService } from './modules/admin/moderation.service.js';
import { createSessionService } from './modules/auth/session.service.js';
import { ordersRouter } from './modules/orders/orders.routes.js';
import { createOrdersService } from './modules/orders/orders.service.js';
import { creatorSiteRouter, siteRouter } from './modules/site/site.routes.js';
import { createSiteService } from './modules/site/site.service.js';
import { creatorAlbumsRouter, publicAlbumsRouter } from './modules/albums/albums.routes.js';
import { createAlbumsService } from './modules/albums/albums.service.js';
import { creatorRouter } from './modules/creators/creator.routes.js';
import { createCreatorService } from './modules/creators/creator.service.js';
import { createImagesService } from './modules/images/images.service.js';
import { createPreviewCdnService } from './modules/images/preview-cdn.service.js';
import { createReportService } from './modules/images/report.service.js';
import {
  myUnlocksRouter,
  publicCreatorsRouter,
  publicImagesRouter,
} from './modules/images/public.routes.js';
import { createPaymentProvider } from './modules/payments/index.js';
import { createPaymentsService } from './modules/payments/payments.service.js';
import { webhooksRouter } from './modules/payments/webhooks.routes.js';
import { clientErrorsRouter } from './routes/client-errors.js';
import { healthRouter } from './routes/health.js';

export interface AppDeps {
  config: AppConfig;
  logger: Logger;
  prisma: PrismaClient;
  mailer: Mailer;
  storage: ObjectStorage;
  /** Solo con el driver de disco (desarrollo/tests): sirve los archivos firmados. */
  localStorage?: { directory: string; secret: string };
  /** CDN opcional para las vistas previas protegidas. Sin él, todo va con URLs firmadas. */
  previewCdn?: PreviewCdn;
  /** `fetch` para las APIs de las pasarelas de pago (en tests, una pasarela falsa). */
  fetch?: typeof fetch;
  /** Permite simular la base caída en tests. Por defecto hace `SELECT 1`. */
  checkDatabase?: () => Promise<boolean>;
  /** Store de los rate limits. Por defecto, Postgres (compartido entre instancias). */
  rateLimitStore?: RateLimitStoreFactory;
  /** Seguimiento de errores (Sentry). Por defecto no reporta nada. */
  errorReporter?: ErrorReporter;
  /** Traduce los stacks del navegador al código original. Por defecto no traduce. */
  stackTranslator?: StackTranslator;
}

/** Arma la app de Express. Recibe sus dependencias para poder testearla. */
export function createApp(deps: AppDeps): Express {
  const { config, logger, prisma, mailer, storage } = deps;
  const checkDatabase = deps.checkDatabase ?? (() => isDatabaseUp(prisma));
  const reporter = deps.errorReporter ?? noopErrorReporter;

  const sessions = createSessionService({ prisma, sessionTtlMs: config.sessionTtlMs });
  const tokens = createAuthTokenService(prisma);
  const auth = createAuthService({ prisma, mailer, logger, config, sessions, tokens });
  const creators = createCreatorService({
    prisma,
    storage,
    logger,
    config: config.images,
    currency: config.site.currency,
  });
  const previewCdn = createPreviewCdnService({ prisma, storage, cdn: deps.previewCdn, logger });
  const images = createImagesService({
    prisma,
    storage,
    logger,
    config: config.images,
    previewCdn,
  });
  const albums = createAlbumsService({ prisma, urls: images.urls, currency: config.site.currency });
  const site = createSiteService({
    prisma,
    storage,
    logger,
    site: config.site,
    creatorSignup: config.creatorSignup,
    maxImagePixels: config.images.maxImagePixels,
    urlTtlSeconds: config.images.previewUrlTtlSeconds,
  });
  const provider = createPaymentProvider(config.payments, config.appUrl, deps.fetch);
  const payments = createPaymentsService({ prisma, provider, logger });
  const orders = createOrdersService({
    prisma,
    payments,
    site,
    logger,
    urls: images.urls,
    appUrl: config.appUrl,
    currency: config.site.currency,
  });
  const reports = createReportService({ prisma });
  const admin = createAdminService({ prisma, currency: config.site.currency });
  const moderation = createModerationService({
    prisma,
    storage,
    logger,
    config: config.images,
    previewCdn,
  });

  const limits = createRateLimiters(
    config.rateLimits,
    deps.rateLimitStore ?? ((prefix) => new PostgresRateLimitStore(prisma, prefix)),
  );

  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(helmet());
  app.use(cors(buildCorsOptions(config.webOrigins)));
  // El healthcheck (Docker, balanceador) pega cada pocos segundos: no lo logueamos.
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/api/health' } }));
  // Webhooks antes de express.json(): la firma se verifica sobre el cuerpo crudo.
  app.use('/api/webhooks', webhooksRouter({ payments, logger, limits }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.use(loadSession(sessions, config));
  app.use(csrfProtection(config));

  app.use('/api/health', healthRouter({ checkDatabase }));
  app.use(
    '/api/client-errors',
    clientErrorsRouter({
      logger,
      reporter,
      limits,
      stacks: deps.stackTranslator ?? noopStackTranslator,
    }),
  );
  app.use('/api/site', siteRouter({ site }));
  app.use('/api/auth', authRouter({ auth, sessions, config, limits }));
  // Antes que /api/creator: si no, su requireCreator respondería por estas rutas también
  // (y /api/creator/site también lo usa un admin sin perfil de fotógrafo).
  app.use('/api/creator/albums', creatorAlbumsRouter({ albums }));
  app.use(
    '/api/creator/site',
    creatorSiteRouter({ site, maxUploadBytes: config.images.maxUploadBytes, limits }),
  );
  app.use('/api/creator', creatorRouter({ creators, images, config, limits }));
  app.use('/api/albums', publicAlbumsRouter({ albums, images }));
  app.use('/api/creators', publicCreatorsRouter({ creators, images, limits, reports }));
  app.use('/api/images', publicImagesRouter({ creators, images, limits, reports }));
  app.use('/api/unlocks', myUnlocksRouter({ images }));
  app.use('/api/orders', ordersRouter({ orders, limits }));
  app.use('/api/admin', adminRouter({ admin, moderation, limits }));
  if (deps.localStorage) app.use(LOCAL_STORAGE_ROUTE, localStorageRouter(deps.localStorage));

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger, reporter));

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
