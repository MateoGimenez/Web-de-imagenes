import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pino } from 'pino';
import request from 'supertest';
import type TestAgent from 'supertest/lib/agent.js';
import { afterAll } from 'vitest';
import { createApp } from '../src/app.js';
import {
  type AppConfig,
  DEFAULT_RATE_LIMITS,
  type RateLimitConfig,
} from '../src/config/app-config.js';
import type { ErrorReporter } from '../src/lib/error-reporter.js';
import type { StackTranslator } from '../src/lib/source-maps.js';
import type { MailMessage, Mailer } from '../src/lib/mailer.js';
import { createPrismaClient } from '../src/lib/prisma.js';
import { createLocalStorage } from '../src/lib/storage/local-storage.js';
import type { PreviewCdn, PublicBucket } from '../src/lib/storage/preview-cdn.js';
import type { RateLimitStoreFactory } from '../src/middlewares/rate-limit.js';
import { PostgresRateLimitStore } from '../src/middlewares/rate-limit-store.js';

/** Una conexión por archivo de test. */
export const prisma = createPrismaClient(getTestDatabaseUrl());
afterAll(async () => {
  await prisma.$disconnect();
});

function getTestDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('Falta TEST_DATABASE_URL');
  return url;
}

/** Mailer falso: guarda los emails en memoria para poder leer los enlaces. */
export class MemoryMailer implements Mailer {
  readonly sent: MailMessage[] = [];

  send(message: MailMessage): Promise<void> {
    this.sent.push(message);
    return Promise.resolve();
  }

  to(email: string): MailMessage[] {
    return this.sent.filter((m) => m.to === email);
  }

  /** Último token enviado a ese email (lo saca del enlace `?token=`). */
  lastTokenFor(email: string): string {
    const messages = this.to(email);
    const last = messages[messages.length - 1];
    const match = last?.text.match(/token=([A-Za-z0-9_-]{43})/);
    if (!match?.[1]) throw new Error(`No hay ningún token enviado a ${email}`);
    return match[1];
  }
}

/** Todos los límites muy altos (para que no molesten); cada test baja el que quiere probar. */
export function generousLimits(overrides: Partial<RateLimitConfig> = {}): RateLimitConfig {
  const generous = Object.fromEntries(
    Object.keys(DEFAULT_RATE_LIMITS).map((key) => [key, { windowMs: 60_000, limit: 1000 }]),
  ) as unknown as RateLimitConfig;
  return { ...generous, ...overrides };
}

/** Carpeta temporal para el almacenamiento local de este archivo de tests. */
export const storageDir = mkdtempSync(path.join(tmpdir(), 'imagenes-test-'));
afterAll(() => {
  rmSync(storageDir, { recursive: true, force: true });
});

export const TEST_ORIGIN = 'http://localhost:5173';
export const TEST_WEBHOOK_SECRET = 'secreto-de-webhooks-de-test-de-32-caracteres';

export function testConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    isProduction: false,
    webOrigins: [TEST_ORIGIN],
    appUrl: 'http://localhost:5173',
    trustProxy: 0,
    sessionSecret: 'secreto-de-test-con-mas-de-32-caracteres!!',
    sessionTtlMs: 30 * 24 * 60 * 60 * 1000,
    emailVerificationTtlMs: 24 * 60 * 60 * 1000,
    passwordResetTtlMs: 60 * 60 * 1000,
    rateLimits: generousLimits(),
    creatorSignup: 'open',
    site: { whatsappNumber: null, transfer: null },
    images: {
      maxUploadBytes: 2 * 1024 * 1024,
      maxImagePixels: 50_000_000,
      priceMinCoins: 1,
      priceMaxCoins: 1000,
      originalUrlTtlSeconds: 120,
      previewUrlTtlSeconds: 300,
      previewStyle: 'watermark',
    },
    coins: { platformFeePercent: 20 },
    payments: {
      provider: 'mock',
      webhookSecret: TEST_WEBHOOK_SECRET,
      webhookToleranceSeconds: 300,
      webhookBaseUrl: 'https://api.ejemplo.com',
    },
    maintenance: { intervalMinutes: 0, pendingPurchaseTtlMs: 24 * 60 * 60 * 1000 },
    ...overrides,
  };
}

export function createTestApp(
  options: {
    config?: Partial<AppConfig>;
    checkDatabase?: () => Promise<boolean>;
    fetch?: typeof fetch;
    /** Para simular varias instancias de la API que comparten los contadores. */
    rateLimitStore?: RateLimitStoreFactory;
    errorReporter?: ErrorReporter;
    stackTranslator?: StackTranslator;
    previewCdn?: PreviewCdn;
  } = {},
) {
  const mailer = new MemoryMailer();
  const config = testConfig(options.config);
  const localStorage = { directory: storageDir, secret: config.sessionSecret };
  const namespace = randomUUID();
  const storage = createLocalStorage(localStorage);
  const app = createApp({
    config,
    logger: pino({ level: 'silent' }),
    prisma,
    mailer,
    storage,
    localStorage,
    // Contadores en Postgres (como en producción), separados por app para que los tests
    // no compartan límites entre sí.
    rateLimitStore:
      options.rateLimitStore ??
      ((prefix) => new PostgresRateLimitStore(prisma, `${namespace}:${prefix}`)),
    ...(options.checkDatabase && { checkDatabase: options.checkDatabase }),
    ...(options.fetch && { fetch: options.fetch }),
    ...(options.errorReporter && { errorReporter: options.errorReporter }),
    ...(options.stackTranslator && { stackTranslator: options.stackTranslator }),
    ...(options.previewCdn && { previewCdn: options.previewCdn }),
  });
  return { app, mailer, storage };
}

export type Agent = TestAgent;

/** Agente que conserva cookies (como un navegador) y ya tiene el token CSRF. */
export async function createAgent(app: ReturnType<typeof createTestApp>['app']) {
  const agent = request.agent(app);
  const res = await agent.get('/api/auth/csrf');
  const { csrfToken } = res.body as { csrfToken: string };
  return { agent, csrfToken };
}

export const uniqueEmail = () => `user-${randomUUID()}@test.com`;
export const PASSWORD = 'clave-segura-123';

type TestApp = ReturnType<typeof createTestApp>['app'];

/** Registra, confirma el email y deja la sesión iniciada en un agente nuevo. */
export async function verifiedUser(app: TestApp, mailer: MemoryMailer) {
  const email = uniqueEmail();
  const { agent, csrfToken } = await createAgent(app);
  await agent
    .post('/api/auth/register')
    .set('X-CSRF-Token', csrfToken)
    .send({ email, password: PASSWORD });
  await agent
    .post('/api/auth/verify-email')
    .set('X-CSRF-Token', csrfToken)
    .send({ token: mailer.lastTokenFor(email) });
  await agent
    .post('/api/auth/login')
    .set('X-CSRF-Token', csrfToken)
    .send({ email, password: PASSWORD });
  return { agent, csrfToken, email };
}

/** Usuario verificado con perfil de creador activo. */
export async function verifiedCreator(app: TestApp, mailer: MemoryMailer) {
  const user = await verifiedUser(app, mailer);
  const handle = `c${randomUUID().replaceAll('-', '').slice(0, 20)}`;
  const res = await user.agent
    .post('/api/creator/activate')
    .set('X-CSRF-Token', user.csrfToken)
    .send({ handle, displayName: 'Creador de prueba' });
  if (res.status !== 201) throw new Error(`No se pudo activar el creador: ${String(res.status)}`);
  return { ...user, handle };
}

/** Bucket público falso, en memoria. `failNext` simula que el CDN no responde. */
export class MemoryBucket implements PublicBucket {
  readonly objects = new Map<string, Buffer>();
  failNext = 0;

  private maybeFail(): void {
    if (this.failNext > 0) {
      this.failNext -= 1;
      throw new Error('CDN caído (simulado)');
    }
  }

  put(key: string, body: Buffer): Promise<void> {
    this.maybeFail();
    this.objects.set(key, body);
    return Promise.resolve();
  }

  delete(keys: readonly string[]): Promise<void> {
    this.maybeFail();
    for (const key of keys) this.objects.delete(key);
    return Promise.resolve();
  }
}

export const CDN_BASE_URL = 'https://vistas.ejemplo.com';
