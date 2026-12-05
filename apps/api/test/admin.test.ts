import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buyPhotos, simulate, startOrder, uploadImage } from './orders-helpers.js';
import { createTestApp, prisma, verifiedCreator, verifiedUser } from './helpers.js';

const { app, mailer } = createTestApp();

type LoggedIn = Awaited<ReturnType<typeof verifiedUser>>;

/** Usuario verificado y promovido a ADMIN (como hace el script admin:promote). */
async function adminUser(): Promise<LoggedIn> {
  const user = await verifiedUser(app, mailer);
  await prisma.user.update({ where: { email: user.email }, data: { role: 'ADMIN' } });
  return user;
}

async function userId(email: string): Promise<string> {
  const user = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
  return user.id;
}

function post(user: LoggedIn, url: string, body: object) {
  return user.agent.post(url).set('X-CSRF-Token', user.csrfToken).send(body);
}

/** El admin pide el original de una foto: deja una acción anotada sobre esa foto. */
async function viewOriginal(admin: LoggedIn, imageId: string) {
  const res = await admin.agent.get(`/api/admin/images/${imageId}/original`);
  expect(res.status).toBe(200);
}

describe('acceso al panel', () => {
  it('rechaza a visitantes (401) y a usuarios comunes o creadores (403)', async () => {
    const user = await verifiedUser(app, mailer);
    const creator = await verifiedCreator(app, mailer);

    const anonymous = await request(app).get('/api/admin/overview');
    expect(anonymous.status).toBe(401);
    expect((await user.agent.get('/api/admin/overview')).status).toBe(403);
    expect((await creator.agent.get('/api/admin/overview')).status).toBe(403);
    expect((await user.agent.get('/api/admin/users?q=test')).status).toBe(403);
    expect((await user.agent.get('/api/admin/orders')).status).toBe(403);
  });

  it('un admin ve el resumen en pesos, sin cachear y sin nada de coins', async () => {
    const admin = await adminUser();
    const creator = await verifiedCreator(app, mailer);
    const before = (await admin.agent.get('/api/admin/overview')).body.overview as {
      paidOrders: number;
      revenueCents: number;
      unlocks: number;
    };
    await buyPhotos(await verifiedUser(app, mailer), [await uploadImage(creator, 120000)]);

    const res = await admin.agent.get('/api/admin/overview');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('no-store');
    const overview = res.body.overview as Record<string, unknown>;
    expect(overview.currency).toBe('ARS');
    // La base es compartida con otros archivos: solo se puede pedir que haya crecido.
    expect(overview.paidOrders).toBeGreaterThanOrEqual(before.paidOrders + 1);
    expect(overview.revenueCents).toBeGreaterThanOrEqual(before.revenueCents + 120000);
    expect(overview.unlocks).toBeGreaterThanOrEqual(before.unlocks + 1);
    expect(JSON.stringify(overview).toLowerCase()).not.toContain('coin');
  });

  it('exige CSRF en las acciones del admin', async () => {
    const admin = await adminUser();
    const creator = await verifiedCreator(app, mailer);
    const imageId = await uploadImage(creator);
    const res = await admin.agent
      .post(`/api/admin/images/${imageId}/moderation`)
      .send({ action: 'remove', note: 'Prueba' });
    expect(res.status).toBe(403);
    expect((await prisma.image.findUniqueOrThrow({ where: { id: imageId } })).status).toBe(
      'PUBLISHED',
    );
  });
});

describe('registro de acciones', () => {
  it('el registro del admin no se puede editar ni borrar', async () => {
    const admin = await adminUser();
    const creator = await verifiedCreator(app, mailer);
    await viewOriginal(admin, await uploadImage(creator));
    const action = await prisma.adminAction.findFirstOrThrow({
      where: { adminId: await userId(admin.email) },
    });
    await expect(
      prisma.adminAction.update({ where: { id: action.id }, data: { note: 'cambiado' } }),
    ).rejects.toThrow();
    await expect(prisma.adminAction.delete({ where: { id: action.id } })).rejects.toThrow();
  });

  it('se recorre de a páginas, de lo más nuevo a lo más viejo, sin repetir', async () => {
    const admin = await adminUser();
    const id = await uploadImage(await verifiedCreator(app, mailer));
    for (let i = 0; i < 5; i++) await viewOriginal(admin, id);

    const seen: { id: string; createdAt: string }[] = [];
    let cursor: string | null = null;
    do {
      const url = `/api/admin/actions?targetId=${id}&limit=2${cursor ? `&cursor=${cursor}` : ''}`;
      const res = await admin.agent.get(url);
      expect(res.status).toBe(200);
      const page = res.body as {
        items: { id: string; createdAt: string }[];
        nextCursor: string | null;
      };
      expect(page.items.length).toBeLessThanOrEqual(2);
      seen.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor);

    expect(seen).toHaveLength(5);
    expect(new Set(seen.map((a) => a.id)).size).toBe(5);
    const dates = seen.map((a) => a.createdAt);
    expect(dates).toEqual([...dates].sort().reverse());

    const all = await admin.agent.get('/api/admin/actions?limit=1');
    expect(all.body.items).toHaveLength(1);
    expect(all.body.nextCursor).toEqual(expect.any(String));
    expect((await admin.agent.get('/api/admin/actions?limit=500')).status).toBe(400);
    expect((await admin.agent.get('/api/admin/actions?cursor=x')).status).toBe(400);
  });

  it('filtra por varios objetivos a la vez', async () => {
    const admin = await adminUser();
    const creator = await verifiedCreator(app, mailer);
    const [a, b, c] = [
      await uploadImage(creator),
      await uploadImage(creator),
      await uploadImage(creator),
    ];
    for (const id of [a, b, c]) await viewOriginal(admin, id);

    const res = await admin.agent.get(`/api/admin/actions?targetId=${a},${b}`);
    expect(res.status).toBe(200);
    const targets = (res.body.items as { targetId: string }[]).map((x) => x.targetId);
    expect(targets.sort()).toEqual([a, b].sort());

    expect((await admin.agent.get(`/api/admin/actions?targetId=${a},nada`)).status).toBe(400);
    const many = Array.from({ length: 6 }, () => randomUUID()).join(',');
    expect((await admin.agent.get(`/api/admin/actions?targetId=${many}`)).status).toBe(400);
  });
});

describe('moderación', () => {
  it('retirar una foto la oculta para todos (también para quien la compró) y restaurarla la deja oculta', async () => {
    const admin = await adminUser();
    const creator = await verifiedCreator(app, mailer);
    const buyer = await verifiedUser(app, mailer);
    const imageId = await uploadImage(creator, 100000);
    await buyPhotos(buyer, [imageId]);

    const removed = await post(admin, `/api/admin/images/${imageId}/moderation`, {
      action: 'remove',
      note: 'Contenido denunciado',
    });
    expect(removed.status).toBe(204);
    expect((await buyer.agent.get(`/api/images/${imageId}`)).status).toBe(404);
    expect((await buyer.agent.get(`/api/images/${imageId}/original`)).status).toBe(404);
    // El fotógrafo no puede volver a publicarla por su cuenta.
    const republish = await creator.agent
      .patch(`/api/creator/images/${imageId}`)
      .set('X-CSRF-Token', creator.csrfToken)
      .send({ status: 'PUBLISHED' });
    expect(republish.status).toBe(403);

    const again = await post(admin, `/api/admin/images/${imageId}/moderation`, {
      action: 'remove',
      note: 'Otra vez',
    });
    expect(again.status).toBe(409);

    const restored = await post(admin, `/api/admin/images/${imageId}/moderation`, {
      action: 'restore',
      note: 'Revisado: estaba bien',
    });
    expect(restored.status).toBe(204);
    const image = await prisma.image.findUniqueOrThrow({ where: { id: imageId } });
    expect(image.status).toBe('HIDDEN');
    // Oculta: quien la compró la sigue viendo.
    expect((await buyer.agent.get(`/api/images/${imageId}`)).status).toBe(200);
  });

  it('el admin puede pedir el original de cualquier foto, y queda anotado', async () => {
    const admin = await adminUser();
    const creator = await verifiedCreator(app, mailer);
    const imageId = await uploadImage(creator, 300000);

    const res = await admin.agent.get(`/api/admin/images/${imageId}/original`);
    expect(res.status).toBe(200);
    expect(res.body.url).toContain('originals/');
    const log = await prisma.adminAction.findFirst({
      where: { targetId: imageId, action: 'image.view_original' },
    });
    expect(log).not.toBeNull();
    // Un usuario común sigue sin poder.
    const user = await verifiedUser(app, mailer);
    expect((await user.agent.get(`/api/images/${imageId}/original`)).status).toBe(403);
  });

  it('el listado de imágenes nunca expone el original', async () => {
    const admin = await adminUser();
    const creator = await verifiedCreator(app, mailer);
    await uploadImage(creator, 150000);
    const res = await admin.agent.get(`/api/admin/images?q=${creator.handle}`);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(JSON.stringify(res.body)).not.toContain('originals/');
  });

  it('suspender a un fotógrafo oculta su perfil y le impide subir; reactivarlo lo devuelve', async () => {
    const admin = await adminUser();
    const creator = await verifiedCreator(app, mailer);
    const profile = await prisma.creatorProfile.findUniqueOrThrow({
      where: { handle: creator.handle },
    });

    const suspend = await post(admin, `/api/admin/creators/${profile.id}/status`, {
      isActive: false,
      note: 'Fotos de terceros sin permiso',
    });
    expect(suspend.status).toBe(204);
    expect((await creator.agent.get(`/api/creators/${creator.handle}`)).status).toBe(404);
    expect((await creator.agent.get('/api/creator/images')).status).toBe(403);

    const twice = await post(admin, `/api/admin/creators/${profile.id}/status`, {
      isActive: false,
      note: 'De nuevo',
    });
    expect(twice.status).toBe(409);

    await post(admin, `/api/admin/creators/${profile.id}/status`, {
      isActive: true,
      note: 'Aclarado con el fotógrafo',
    });
    expect((await creator.agent.get(`/api/creators/${creator.handle}`)).status).toBe(200);
  });

  it('suspender a un fotógrafo no le quita a nadie las fotos que ya compró', async () => {
    const admin = await adminUser();
    const creator = await verifiedCreator(app, mailer);
    const imageId = await uploadImage(creator, 1500);
    const buyer = await verifiedUser(app, mailer);
    const stranger = await verifiedUser(app, mailer);
    await buyPhotos(buyer, [imageId]);
    const profile = await prisma.creatorProfile.findUniqueOrThrow({
      where: { handle: creator.handle },
    });

    const suspend = await post(admin, `/api/admin/creators/${profile.id}/status`, {
      isActive: false,
      note: 'Fotos de terceros sin permiso',
    });
    expect(suspend.status).toBe(204);

    // Quien la compró la sigue teniendo: en Mis fotos, en el visor y el original.
    const mine = await buyer.agent.get('/api/unlocks');
    expect(mine.status).toBe(200);
    expect(
      (mine.body as { items: { image: { id: string } }[] }).items.map((i) => i.image.id),
    ).toEqual([imageId]);
    expect((await buyer.agent.get(`/api/images/${imageId}`)).status).toBe(200);
    expect((await buyer.agent.get(`/api/images/${imageId}/original`)).status).toBe(200);

    // Para todos los demás, la foto ya no existe.
    expect((await stranger.agent.get(`/api/images/${imageId}`)).status).toBe(404);
    expect((await stranger.agent.get(`/api/images/${imageId}/original`)).status).toBe(404);
  });
});

describe('denuncias', () => {
  async function reportedImage() {
    const creator = await verifiedCreator(app, mailer);
    const imageId = await uploadImage(creator);
    const reporter = await verifiedUser(app, mailer);
    const res = await post(reporter, `/api/images/${imageId}/reports`, {
      reason: 'privacy',
      details: 'Soy yo y no quiero que esté publicada',
    });
    expect(res.status).toBe(201);
    return { creator, imageId, reporter };
  }

  it('un usuario denuncia una vez; repetir mientras está abierta da 409', async () => {
    const { imageId, reporter } = await reportedImage();
    const again = await post(reporter, `/api/images/${imageId}/reports`, { reason: 'other' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_REPORTED');
  });

  it('valida el motivo, exige sesión y no deja denunciar la propia foto', async () => {
    const creator = await verifiedCreator(app, mailer);
    const imageId = await uploadImage(creator);
    const user = await verifiedUser(app, mailer);
    expect((await post(user, `/api/images/${imageId}/reports`, { reason: 'spam' })).status).toBe(
      400,
    );
    const anonymous = await request(app)
      .post(`/api/images/${imageId}/reports`)
      .send({ reason: 'other' });
    expect(anonymous.status).toBe(403); // sin token CSRF ni sesión
    expect(
      (await post(creator, `/api/images/${imageId}/reports`, { reason: 'other' })).status,
    ).toBe(400);
  });

  it('descartar una denuncia deja la foto publicada', async () => {
    const admin = await adminUser();
    const { imageId } = await reportedImage();
    const list = await admin.agent.get('/api/admin/reports');
    const report = (list.body.items as { id: string; image: { id: string } }[]).find(
      (item) => item.image.id === imageId,
    );
    expect(report).toBeDefined();

    const res = await post(admin, `/api/admin/reports/${report?.id ?? ''}/resolution`, {
      resolution: 'dismiss',
      note: 'No corresponde',
    });
    expect(res.status).toBe(204);
    const image = await prisma.image.findUniqueOrThrow({ where: { id: imageId } });
    expect(image.status).toBe('PUBLISHED');
    // Cerrada: no se puede resolver de nuevo.
    const again = await post(admin, `/api/admin/reports/${report?.id ?? ''}/resolution`, {
      resolution: 'remove_image',
      note: 'Cambio de idea',
    });
    expect(again.status).toBe(409);
  });

  it('darle la razón retira la foto y cierra todas sus denuncias abiertas', async () => {
    const admin = await adminUser();
    const { imageId } = await reportedImage();
    const other = await verifiedUser(app, mailer);
    await post(other, `/api/images/${imageId}/reports`, { reason: 'inappropriate' });
    const report = await prisma.report.findFirstOrThrow({ where: { imageId } });

    const res = await post(admin, `/api/admin/reports/${report.id}/resolution`, {
      resolution: 'remove_image',
      note: 'Pedido de la persona fotografiada',
    });
    expect(res.status).toBe(204);
    expect((await prisma.image.findUniqueOrThrow({ where: { id: imageId } })).status).toBe(
      'REMOVED',
    );
    const open = await prisma.report.count({ where: { imageId, status: 'OPEN' } });
    expect(open).toBe(0);
  });
});

describe('usuarios', () => {
  it('busca por email y muestra fotos compradas y pedidos pagados', async () => {
    const admin = await adminUser();
    const creator = await verifiedCreator(app, mailer);
    const buyer = await verifiedUser(app, mailer);
    await buyPhotos(buyer, [await uploadImage(creator, 50000)]);
    await buyPhotos(buyer, [await uploadImage(creator, 50000)]);
    await startOrder(buyer, [await uploadImage(creator, 50000)]); // sin pagar: no cuenta

    const res = await admin.agent.get(`/api/admin/users?q=${buyer.email}`);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({
      email: buyer.email,
      unlockCount: 2,
      orderCount: 2,
      creator: null,
    });

    const one = await admin.agent.get(`/api/admin/users/${await userId(buyer.email)}`);
    expect(one.body.user).toMatchObject({ unlockCount: 2, orderCount: 2 });
    expect((await admin.agent.get(`/api/admin/users/${randomUUID()}`)).status).toBe(404);
    expect((await admin.agent.get('/api/admin/users?q=ab')).status).toBe(400);
  });
});

describe('pedidos', () => {
  it('lista los pedidos con su comprador y filtra por estado y email', async () => {
    const admin = await adminUser();
    const creator = await verifiedCreator(app, mailer);
    const buyer = await verifiedUser(app, mailer);
    const paid = await buyPhotos(buyer, [await uploadImage(creator, 80000)]);
    const { order: failed } = await startOrder(buyer, [await uploadImage(creator, 60000)]);
    expect((await simulate(buyer, failed.id, 'rejected')).status).toBe(200);
    const { order: pending } = await startOrder(buyer, [await uploadImage(creator, 40000)]);

    const list = async (query: string) => {
      const res = await admin.agent.get(`/api/admin/orders?q=${buyer.email}${query}`);
      expect(res.status).toBe(200);
      return res.body.items as Record<string, unknown>[];
    };
    const all = await list('');
    expect(all.map((o) => o.id)).toEqual([pending.id, failed.id, paid.id]);
    expect(all[2]).toMatchObject({
      status: 'PAID',
      provider: 'mock',
      providerPaymentId: expect.any(String),
      itemCount: 1,
      subtotalCents: 80000,
      discountCents: 0,
      totalCents: 80000,
      currency: 'ARS',
      paidAt: expect.any(String),
      refundedAt: null,
      user: { email: buyer.email },
    });
    expect((await list('&status=PAID')).map((o) => o.id)).toEqual([paid.id]);
    expect((await list('&status=FAILED')).map((o) => o.id)).toEqual([failed.id]);
    expect((await list('&status=PENDING')).map((o) => o.id)).toEqual([pending.id]);
    // El email se busca sin importar mayúsculas.
    const upper = await admin.agent.get(`/api/admin/orders?q=${buyer.email.toUpperCase()}`);
    expect(upper.body.items).toHaveLength(3);

    expect((await admin.agent.get('/api/admin/orders?status=RARO')).status).toBe(400);
  });

  it('pagina con cursor sin repetir', async () => {
    const admin = await adminUser();
    const creator = await verifiedCreator(app, mailer);
    const buyer = await verifiedUser(app, mailer);
    for (let i = 0; i < 3; i++) await startOrder(buyer, [await uploadImage(creator, 10000)]);

    const first = await admin.agent.get(`/api/admin/orders?q=${buyer.email}&limit=2`);
    expect(first.body.items).toHaveLength(2);
    expect(first.body.nextCursor).toEqual(expect.any(String));
    const second = await admin.agent.get(
      `/api/admin/orders?q=${buyer.email}&limit=2&cursor=${first.body.nextCursor as string}`,
    );
    expect(second.body.items).toHaveLength(1);
    expect(second.body.nextCursor).toBeNull();
    const ids = [...first.body.items, ...second.body.items].map((o: { id: string }) => o.id);
    expect(new Set(ids).size).toBe(3);
  });
});
