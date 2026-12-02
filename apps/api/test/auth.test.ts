import { hashToken } from '../src/lib/crypto.js';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  type Agent,
  createAgent,
  createTestApp,
  type MemoryMailer,
  PASSWORD,
  prisma,
  uniqueEmail,
} from './helpers.js';

function setCookies(res: request.Response): string[] {
  const header = res.headers['set-cookie'] as string[] | string | undefined;
  if (header === undefined) return [];
  return Array.isArray(header) ? header : [header];
}

function sessionCookie(res: request.Response): string | undefined {
  return setCookies(res).find((c) => c.startsWith('sid='));
}

async function register(agent: Agent, csrfToken: string, email: string, password = PASSWORD) {
  return agent.post('/api/auth/register').set('X-CSRF-Token', csrfToken).send({ email, password });
}

async function login(agent: Agent, csrfToken: string, email: string, password = PASSWORD) {
  return agent.post('/api/auth/login').set('X-CSRF-Token', csrfToken).send({ email, password });
}

/** Registra, verifica el email y deja la sesión iniciada en el agente. */
async function verifiedUser(app: ReturnType<typeof createTestApp>['app'], mailer: MemoryMailer) {
  const email = uniqueEmail();
  const { agent, csrfToken } = await createAgent(app);
  await register(agent, csrfToken, email);
  await agent
    .post('/api/auth/verify-email')
    .set('X-CSRF-Token', csrfToken)
    .send({ token: mailer.lastTokenFor(email) });
  await login(agent, csrfToken, email);
  return { agent, csrfToken, email };
}

describe('CSRF', () => {
  it('rechaza un POST sin token o con token inválido', async () => {
    const { app } = createTestApp();
    const { agent } = await createAgent(app);

    const withoutToken = await agent
      .post('/api/auth/login')
      .send({ email: 'a@b.com', password: 'x' });
    const wrongToken = await agent
      .post('/api/auth/login')
      .set('X-CSRF-Token', 'inventado')
      .send({ email: 'a@b.com', password: 'x' });

    expect(withoutToken.status).toBe(403);
    expect(withoutToken.body.error.code).toBe('CSRF_INVALID');
    expect(wrongToken.status).toBe(403);
  });

  it('rechaza el token de otro navegador (está atado a su cookie)', async () => {
    const { app } = createTestApp();
    const { csrfToken: tokenFromOtherBrowser } = await createAgent(app);
    const { agent } = await createAgent(app);

    const res = await agent
      .post('/api/auth/login')
      .set('X-CSRF-Token', tokenFromOtherBrowser)
      .send({ email: 'a@b.com', password: 'x' });

    expect(res.status).toBe(403);
  });
});

describe('registro', () => {
  it('crea el usuario con hash argon2id, su wallet en 0 y envía el email de verificación', async () => {
    const { app, mailer } = createTestApp();
    const { agent, csrfToken } = await createAgent(app);
    const email = uniqueEmail();

    const res = await register(agent, csrfToken, `  ${email.toUpperCase()} `);

    expect(res.status).toBe(201);
    const user = await prisma.user.findUniqueOrThrow({
      where: { email },
      include: { wallet: true },
    });
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user.passwordHash).not.toContain(PASSWORD);
    expect(user.emailVerifiedAt).toBeNull();
    expect(user.role).toBe('USER');
    expect(user.wallet?.balanceCoins).toBe(0);
    expect(mailer.to(email)[0]?.subject).toBe('Confirmá tu email');
  });

  it('con un email ya registrado responde igual, no crea otra cuenta y avisa al dueño', async () => {
    const { app, mailer } = createTestApp();
    const { agent, csrfToken } = await createAgent(app);
    const email = uniqueEmail();

    const first = await register(agent, csrfToken, email);
    const second = await register(agent, csrfToken, email, 'otra-clave-distinta');

    expect(second.status).toBe(first.status);
    expect(second.body).toEqual(first.body);
    expect(await prisma.user.count({ where: { email } })).toBe(1);
    expect(mailer.to(email).map((m) => m.subject)).toEqual([
      'Confirmá tu email',
      'Ya tenés una cuenta',
    ]);
  });

  it('valida email y contraseña', async () => {
    const { app } = createTestApp();
    const { agent, csrfToken } = await createAgent(app);

    const badEmail = await register(agent, csrfToken, 'no-es-email');
    const shortPassword = await register(agent, csrfToken, uniqueEmail(), '123');

    expect(badEmail.status).toBe(400);
    expect(shortPassword.status).toBe(400);
    expect(shortPassword.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('login y sesión', () => {
  it('inicia sesión con cookie httpOnly + SameSite y guarda solo el hash del token', async () => {
    const { app } = createTestApp();
    const { agent, csrfToken } = await createAgent(app);
    const email = uniqueEmail();
    await register(agent, csrfToken, email);

    const res = await login(agent, csrfToken, email);

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email, role: 'USER', emailVerified: false });
    expect(res.body.user.passwordHash).toBeUndefined();

    const cookie = sessionCookie(res);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    const token = /^sid=([^;]+)/.exec(cookie ?? '')?.[1] ?? '';
    const stored = await prisma.session.findMany({ where: { user: { email } } });
    expect(stored).toHaveLength(1);
    expect(stored[0]?.tokenHash).toBe(hashToken(token));
    expect(stored[0]?.tokenHash).not.toBe(token);

    const me = await agent.get('/api/auth/me');
    expect(me.body.user.email).toBe(email);
  });

  it('da el mismo error para contraseña incorrecta y para email inexistente', async () => {
    const { app } = createTestApp();
    const { agent, csrfToken } = await createAgent(app);
    const email = uniqueEmail();
    await register(agent, csrfToken, email);

    const wrongPassword = await login(agent, csrfToken, email, 'clave-incorrecta');
    const unknownEmail = await login(agent, csrfToken, uniqueEmail());

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(sessionCookie(wrongPassword)).toBeUndefined();
  });

  it('logout borra la sesión de la base y la cookie deja de servir', async () => {
    const { app } = createTestApp();
    const { agent, csrfToken } = await createAgent(app);
    const email = uniqueEmail();
    await register(agent, csrfToken, email);
    const loginRes = await login(agent, csrfToken, email);
    const oldCookie = (sessionCookie(loginRes) ?? '').split(';')[0] ?? '';

    const logout = await agent.post('/api/auth/logout').set('X-CSRF-Token', csrfToken);

    expect(logout.status).toBe(204);
    expect((await agent.get('/api/auth/me')).body.user).toBeNull();
    expect(await prisma.session.count({ where: { user: { email } } })).toBe(0);
    // Reusar la cookie vieja (p. ej. robada) no sirve.
    const reused = await request(app).get('/api/auth/me').set('Cookie', oldCookie);
    expect(reused.body.user).toBeNull();
  });

  it('una sesión vencida no sirve y se borra', async () => {
    const { app } = createTestApp();
    const { agent, csrfToken } = await createAgent(app);
    const email = uniqueEmail();
    await register(agent, csrfToken, email);
    await login(agent, csrfToken, email);
    await prisma.session.updateMany({
      where: { user: { email } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const me = await agent.get('/api/auth/me');

    expect(me.body.user).toBeNull();
    expect(await prisma.session.count({ where: { user: { email } } })).toBe(0);
  });

  it('renueva la sesión cuando le queda menos de la mitad de vida', async () => {
    const { app } = createTestApp();
    const { agent, csrfToken } = await createAgent(app);
    const email = uniqueEmail();
    await register(agent, csrfToken, email);
    await login(agent, csrfToken, email);
    const soon = new Date(Date.now() + 60_000);
    await prisma.session.updateMany({ where: { user: { email } }, data: { expiresAt: soon } });

    const me = await agent.get('/api/auth/me');

    expect(me.body.user.email).toBe(email);
    expect(sessionCookie(me)).toBeDefined();
    const session = await prisma.session.findFirstOrThrow({ where: { user: { email } } });
    expect(session.expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * 24 * 60 * 60 * 1000);
  });
});

describe('verificación de email', () => {
  it('el enlace confirma el email y solo sirve una vez', async () => {
    const { app, mailer } = createTestApp();
    const { agent, csrfToken } = await createAgent(app);
    const email = uniqueEmail();
    await register(agent, csrfToken, email);
    const token = mailer.lastTokenFor(email);

    const first = await agent
      .post('/api/auth/verify-email')
      .set('X-CSRF-Token', csrfToken)
      .send({ token });
    const second = await agent
      .post('/api/auth/verify-email')
      .set('X-CSRF-Token', csrfToken)
      .send({ token });

    expect(first.status).toBe(200);
    expect(second.status).toBe(400);
    expect(second.body.error.code).toBe('INVALID_TOKEN');
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.emailVerifiedAt).not.toBeNull();
  });

  it('rechaza un enlace vencido', async () => {
    const { app, mailer } = createTestApp({ config: { emailVerificationTtlMs: -1000 } });
    const { agent, csrfToken } = await createAgent(app);
    const email = uniqueEmail();
    await register(agent, csrfToken, email);

    const res = await agent
      .post('/api/auth/verify-email')
      .set('X-CSRF-Token', csrfToken)
      .send({ token: mailer.lastTokenFor(email) });

    expect(res.status).toBe(400);
  });

  it('reenviar invalida el enlace anterior', async () => {
    const { app, mailer } = createTestApp();
    const { agent, csrfToken } = await createAgent(app);
    const email = uniqueEmail();
    await register(agent, csrfToken, email);
    const oldToken = mailer.lastTokenFor(email);
    await login(agent, csrfToken, email);

    const resend = await agent.post('/api/auth/resend-verification').set('X-CSRF-Token', csrfToken);
    const withOld = await agent
      .post('/api/auth/verify-email')
      .set('X-CSRF-Token', csrfToken)
      .send({ token: oldToken });
    const withNew = await agent
      .post('/api/auth/verify-email')
      .set('X-CSRF-Token', csrfToken)
      .send({ token: mailer.lastTokenFor(email) });

    expect(resend.status).toBe(200);
    expect(withOld.status).toBe(400);
    expect(withNew.status).toBe(200);
  });

  it('reenviar exige sesión', async () => {
    const { app } = createTestApp();
    const { agent, csrfToken } = await createAgent(app);

    const res = await agent.post('/api/auth/resend-verification').set('X-CSRF-Token', csrfToken);

    expect(res.status).toBe(401);
  });
});

describe('recuperación de contraseña', () => {
  it('con un email desconocido responde igual y no envía nada', async () => {
    const { app, mailer } = createTestApp();
    const { agent, csrfToken } = await createAgent(app);
    const email = uniqueEmail();
    await register(agent, csrfToken, email);

    const known = await agent
      .post('/api/auth/forgot-password')
      .set('X-CSRF-Token', csrfToken)
      .send({ email });
    const unknown = await agent
      .post('/api/auth/forgot-password')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: uniqueEmail() });

    expect(unknown.status).toBe(known.status);
    expect(unknown.body).toEqual(known.body);
    expect(mailer.sent.filter((m) => m.subject === 'Restablecé tu contraseña')).toHaveLength(1);
  });

  it('cambia la contraseña, cierra todas las sesiones y el enlace no se reutiliza', async () => {
    const { app, mailer } = createTestApp();
    const { agent: browserA, csrfToken: csrfA } = await createAgent(app);
    const { agent: browserB, csrfToken: csrfB } = await createAgent(app);
    const email = uniqueEmail();
    await register(browserA, csrfA, email);
    await login(browserA, csrfA, email);
    await login(browserB, csrfB, email);

    await browserB.post('/api/auth/forgot-password').set('X-CSRF-Token', csrfB).send({ email });
    const token = mailer.lastTokenFor(email);
    const newPassword = 'una-clave-nueva-456';
    const reset = await browserB
      .post('/api/auth/reset-password')
      .set('X-CSRF-Token', csrfB)
      .send({ token, password: newPassword });
    const reuse = await browserB
      .post('/api/auth/reset-password')
      .set('X-CSRF-Token', csrfB)
      .send({ token, password: 'otra-clave-789' });

    expect(reset.status).toBe(200);
    expect(reuse.status).toBe(400);
    expect((await browserA.get('/api/auth/me')).body.user).toBeNull();
    expect((await login(browserA, csrfA, email)).status).toBe(401);
    expect((await login(browserA, csrfA, email, newPassword)).status).toBe(200);
    // Usar el enlace demuestra que el email es suyo.
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.emailVerifiedAt).not.toBeNull();
    expect(mailer.to(email).at(-1)?.subject).toBe('Tu contraseña cambió');
  });
});

describe('rate limiting', () => {
  it('bloquea un email tras varios logins fallidos, aunque cambie la IP', async () => {
    const { app } = createTestApp({
      config: {
        rateLimits: {
          ...createLimits(1000),
          loginFailuresPerEmail: { windowMs: 60_000, limit: 3 },
        },
      },
    });
    const { agent, csrfToken } = await createAgent(app);
    const email = uniqueEmail();
    await register(agent, csrfToken, email);

    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      statuses.push((await login(agent, csrfToken, email, 'mal')).status);
    }
    // Incluso con la contraseña correcta queda bloqueado hasta que pase la ventana.
    const correct = await login(agent, csrfToken, email);

    expect(statuses).toEqual([401, 401, 401, 429]);
    expect(correct.status).toBe(429);
    expect(correct.body.error.code).toBe('TOO_MANY_REQUESTS');
  });

  it('limita el registro por IP', async () => {
    const { app } = createTestApp({
      config: {
        rateLimits: { ...createLimits(1000), registerPerIp: { windowMs: 60_000, limit: 2 } },
      },
    });
    const { agent, csrfToken } = await createAgent(app);

    const statuses: number[] = [];
    for (let i = 0; i < 3; i++) {
      statuses.push((await register(agent, csrfToken, uniqueEmail())).status);
    }

    expect(statuses).toEqual([201, 201, 429]);
  });
});

describe('perfil de creador', () => {
  it('exige email verificado', async () => {
    const { app } = createTestApp();
    const { agent, csrfToken } = await createAgent(app);
    const email = uniqueEmail();
    await register(agent, csrfToken, email);
    await login(agent, csrfToken, email);

    const res = await agent
      .post('/api/creator/activate')
      .set('X-CSRF-Token', csrfToken)
      .send({ handle: 'ana', displayName: 'Ana' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('exige sesión', async () => {
    const { app } = createTestApp();
    const { agent, csrfToken } = await createAgent(app);

    const res = await agent
      .post('/api/creator/activate')
      .set('X-CSRF-Token', csrfToken)
      .send({ handle: 'ana', displayName: 'Ana' });

    expect(res.status).toBe(401);
  });

  it('activa el perfil, cambia el rol a CREATOR y no permite repetir handle ni perfil', async () => {
    const { app, mailer } = createTestApp();
    const owner = await verifiedUser(app, mailer);
    const other = await verifiedUser(app, mailer);
    const handle = `ana_${String(Date.now())}`.slice(0, 30);

    const activate = await owner.agent
      .post('/api/creator/activate')
      .set('X-CSRF-Token', owner.csrfToken)
      .send({ handle: handle.toUpperCase(), displayName: 'Ana Fotos' });
    const again = await owner.agent
      .post('/api/creator/activate')
      .set('X-CSRF-Token', owner.csrfToken)
      .send({ handle: `${handle.slice(0, 25)}x`, displayName: 'Ana' });
    const sameHandle = await other.agent
      .post('/api/creator/activate')
      .set('X-CSRF-Token', other.csrfToken)
      .send({ handle, displayName: 'Otra' });
    const reserved = await other.agent
      .post('/api/creator/activate')
      .set('X-CSRF-Token', other.csrfToken)
      .send({ handle: 'admin', displayName: 'Otra' });

    expect(activate.status).toBe(201);
    expect(activate.body.user).toMatchObject({ role: 'CREATOR', creatorHandle: handle });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_CREATOR');
    expect(sameHandle.status).toBe(409);
    expect(sameHandle.body.error.code).toBe('HANDLE_TAKEN');
    expect(reserved.status).toBe(409);
    expect((await owner.agent.get('/api/auth/me')).body.user.creatorHandle).toBe(handle);
  });
});

function createLimits(limit: number) {
  const rule = { windowMs: 60_000, limit };
  return {
    loginPerIp: rule,
    loginFailuresPerEmail: rule,
    registerPerIp: rule,
    passwordResetPerIp: rule,
    emailTokenPerIp: rule,
    resendVerificationPerUser: rule,
  };
}
