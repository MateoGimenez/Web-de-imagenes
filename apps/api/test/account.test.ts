import { describe, expect, it } from 'vitest';
import {
  type Agent,
  createAgent,
  createTestApp,
  generousLimits,
  PASSWORD,
  verifiedUser,
} from './helpers.js';

type App = ReturnType<typeof createTestApp>['app'];

/** Inicia sesión con la misma cuenta en otro "navegador". */
async function loginElsewhere(app: App, email: string, password = PASSWORD) {
  const { agent, csrfToken } = await createAgent(app);
  const res = await agent
    .post('/api/auth/login')
    .set('X-CSRF-Token', csrfToken)
    .set('User-Agent', 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile')
    .send({ email, password });
  return { agent, csrfToken, status: res.status };
}

async function currentUser(agent: Agent) {
  const res = await agent.get('/api/auth/me');
  return (res.body as { user: { email: string } | null }).user;
}

const NEW_PASSWORD = 'otra-clave-segura-456';

describe('POST /api/auth/change-password', () => {
  it('cambia la contraseña, deja esta sesión abierta y cierra las otras', async () => {
    const { app, mailer } = createTestApp();
    const me = await verifiedUser(app, mailer);
    const phone = await loginElsewhere(app, me.email);
    expect(await currentUser(phone.agent)).not.toBeNull();

    const res = await me.agent
      .post('/api/auth/change-password')
      .set('X-CSRF-Token', me.csrfToken)
      .send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      message: 'Tu contraseña cambió y cerramos tus sesiones en los otros dispositivos.',
    });
    expect(await currentUser(me.agent)).not.toBeNull();
    expect(await currentUser(phone.agent)).toBeNull();
    expect((await loginElsewhere(app, me.email)).status).toBe(401);
    expect((await loginElsewhere(app, me.email, NEW_PASSWORD)).status).toBe(200);
    expect(mailer.to(me.email).at(-1)?.subject).toBe('Tu contraseña cambió');
  });

  it('exige la contraseña actual correcta', async () => {
    const { app, mailer } = createTestApp();
    const me = await verifiedUser(app, mailer);

    const res = await me.agent
      .post('/api/auth/change-password')
      .set('X-CSRF-Token', me.csrfToken)
      .send({ currentPassword: 'no-es-esta', newPassword: NEW_PASSWORD });

    expect(res.status).toBe(400);
    expect((res.body as { error: { code: string } }).error.code).toBe('WRONG_PASSWORD');
    expect((await loginElsewhere(app, me.email)).status).toBe(200);
  });

  it('rechaza repetir la misma contraseña y pide sesión', async () => {
    const { app, mailer } = createTestApp();
    const me = await verifiedUser(app, mailer);
    const same = await me.agent
      .post('/api/auth/change-password')
      .set('X-CSRF-Token', me.csrfToken)
      .send({ currentPassword: PASSWORD, newPassword: PASSWORD });
    expect(same.status).toBe(400);

    const anonymous = await createAgent(app);
    const res = await anonymous.agent
      .post('/api/auth/change-password')
      .set('X-CSRF-Token', anonymous.csrfToken)
      .send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
    expect(res.status).toBe(401);
  });

  it('frena los intentos fallidos repetidos (adivinar la contraseña con una sesión robada)', async () => {
    const { app, mailer } = createTestApp({
      config: {
        rateLimits: generousLimits({
          changePasswordFailuresPerUser: { windowMs: 60_000, limit: 2 },
        }),
      },
    });
    const me = await verifiedUser(app, mailer);
    const attempt = (currentPassword: string) =>
      me.agent
        .post('/api/auth/change-password')
        .set('X-CSRF-Token', me.csrfToken)
        .send({ currentPassword, newPassword: NEW_PASSWORD });

    expect((await attempt('mal-1')).status).toBe(400);
    expect((await attempt('mal-2')).status).toBe(400);
    expect((await attempt(PASSWORD)).status).toBe(429);
  });
});

describe('sesiones abiertas', () => {
  it('lista las sesiones de la cuenta y marca la actual', async () => {
    const { app, mailer } = createTestApp();
    const me = await verifiedUser(app, mailer);
    await loginElsewhere(app, me.email);
    const other = await verifiedUser(app, mailer);

    const res = await me.agent.get('/api/auth/sessions');

    expect(res.status).toBe(200);
    const items = (res.body as { items: { current: boolean; userAgent: string | null }[] }).items;
    expect(items).toHaveLength(2);
    expect(items.filter((s) => s.current)).toHaveLength(1);
    expect(items.some((s) => s.userAgent?.includes('Android'))).toBe(true);
    // Las sesiones de otra cuenta no aparecen.
    const others = (await other.agent.get('/api/auth/sessions')).body as { items: unknown[] };
    expect(others.items).toHaveLength(1);
  });

  it('cierra una sesión puntual, pero no la actual ni una ajena', async () => {
    const { app, mailer } = createTestApp();
    const me = await verifiedUser(app, mailer);
    const phone = await loginElsewhere(app, me.email);
    const stranger = await verifiedUser(app, mailer);

    interface Item {
      id: string;
      current: boolean;
    }
    const mine = (await me.agent.get('/api/auth/sessions')).body as { items: Item[] };
    const phoneSession = mine.items.find((s) => !s.current);
    const currentSession = mine.items.find((s) => s.current);
    const strangerSession = (
      (await stranger.agent.get('/api/auth/sessions')).body as { items: Item[] }
    ).items[0];
    const remove = (id: string) =>
      me.agent.delete(`/api/auth/sessions/${id}`).set('X-CSRF-Token', me.csrfToken);

    expect((await remove(currentSession?.id ?? '')).status).toBe(400);
    expect((await remove(strangerSession?.id ?? '')).status).toBe(404);
    expect((await remove('no-es-un-id')).status).toBe(404);
    expect(await currentUser(stranger.agent)).not.toBeNull();

    expect((await remove(phoneSession?.id ?? '')).status).toBe(204);
    expect(await currentUser(phone.agent)).toBeNull();
    expect(await currentUser(me.agent)).not.toBeNull();
  });

  it('cierra todas las otras sesiones de una vez', async () => {
    const { app, mailer } = createTestApp();
    const me = await verifiedUser(app, mailer);
    const phone = await loginElsewhere(app, me.email);
    const tablet = await loginElsewhere(app, me.email);

    const res = await me.agent
      .post('/api/auth/sessions/revoke-others')
      .set('X-CSRF-Token', me.csrfToken);

    expect(res.body).toEqual({ revoked: 2 });
    expect(await currentUser(phone.agent)).toBeNull();
    expect(await currentUser(tablet.agent)).toBeNull();
    expect(await currentUser(me.agent)).not.toBeNull();
  });
});
