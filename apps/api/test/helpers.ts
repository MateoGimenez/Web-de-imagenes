import { randomUUID } from 'node:crypto';
import { pino } from 'pino';
import request from 'supertest';
import type TestAgent from 'supertest/lib/agent.js';
import { afterAll } from 'vitest';
import { createApp } from '../src/app.js';
import { type AppConfig, type RateLimitConfig } from '../src/config/app-config.js';
import type { MailMessage, Mailer } from '../src/lib/mailer.js';
import { createPrismaClient } from '../src/lib/prisma.js';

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

const GENEROUS_LIMIT = { windowMs: 60_000, limit: 1000 };
const TEST_RATE_LIMITS: RateLimitConfig = {
  loginPerIp: GENEROUS_LIMIT,
  loginFailuresPerEmail: GENEROUS_LIMIT,
  registerPerIp: GENEROUS_LIMIT,
  passwordResetPerIp: GENEROUS_LIMIT,
  emailTokenPerIp: GENEROUS_LIMIT,
  resendVerificationPerUser: GENEROUS_LIMIT,
};

export const TEST_ORIGIN = 'http://localhost:5173';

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
    rateLimits: TEST_RATE_LIMITS,
    ...overrides,
  };
}

export function createTestApp(
  options: { config?: Partial<AppConfig>; checkDatabase?: () => Promise<boolean> } = {},
) {
  const mailer = new MemoryMailer();
  const app = createApp({
    config: testConfig(options.config),
    logger: pino({ level: 'silent' }),
    prisma,
    mailer,
    ...(options.checkDatabase && { checkDatabase: options.checkDatabase }),
  });
  return { app, mailer };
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
