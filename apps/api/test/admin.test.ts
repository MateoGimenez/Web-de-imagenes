import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  balanceOf,
  buyCoins,
  createPackage,
  expectLedgerConsistent,
  unlock,
  uploadImage,
} from './coins-helpers.js';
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

function adjust(admin: LoggedIn, targetUserId: string, amount: number, key = randomUUID()) {
  return post(admin, `/api/admin/users/${targetUserId}/adjustments`, {
    amount,
    note: 'Compensación por error de pago',
    idempotencyKey: key,
  });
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
  });

  it('un admin ve el resumen, sin cachear', async () => {
    const admin = await adminUser();
    const res = await admin.agent.get('/api/admin/overview');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('no-store');
    expect(res.body.overview.feePercent).toBe(20);
    expect(Number.isInteger(res.body.overview.coinsInWallets)).toBe(true);
  });

  it('exige CSRF en las acciones del admin', async () => {
    const admin = await adminUser();
    const target = await verifiedUser(app, mailer);
    const res = await admin.agent
      .post(`/api/admin/users/${await userId(target.email)}/adjustments`)
      .send({ amount: 10, note: 'Prueba', idempotencyKey: randomUUID() });
    expect(res.status).toBe(403);
  });
});

describe('ajustes de coins', () => {
  it('suma y resta coins con autor y motivo, y deja el libro consistente', async () => {
    const admin = await adminUser();
    const target = await verifiedUser(app, mailer);
    const id = await userId(target.email);

    const plus = await adjust(admin, id, 50);
    expect(plus.status).toBe(201);
    expect(plus.body).toMatchObject({ balanceCoins: 50, alreadyApplied: false });
    const minus = await adjust(admin, id, -20);
    expect(minus.status).toBe(201);
    expect(await balanceOf(target)).toBe(30);

    const movement = await prisma.coinTransaction.findUniqueOrThrow({
      where: { id: minus.body.transactionId as string },
    });
    expect(movement).toMatchObject({ type: 'ADJUSTMENT', amount: -20, balanceAfter: 30 });
    expect(movement.createdById).toBe(await userId(admin.email));
    expect(movement.note).toBe('Compensación por error de pago');

    const actions = await prisma.adminAction.findMany({ where: { targetId: id } });
    expect(actions.map((a) => a.action)).toEqual(['wallet.adjust', 'wallet.adjust']);
    await expectLedgerConsistent(target.email);
  });

  it('nunca deja un saldo negativo', async () => {
    const admin = await adminUser();
    const target = await verifiedUser(app, mailer);
    const id = await userId(target.email);
    await adjust(admin, id, 10);

    const res = await adjust(admin, id, -11);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_COINS');
    expect(await balanceOf(target)).toBe(10);
  });

  it('el mismo formulario enviado muchas veces a la vez ajusta UNA sola vez', async () => {
    const admin = await adminUser();
    const target = await verifiedUser(app, mailer);
    const id = await userId(target.email);
    const key = randomUUID();

    const results = await Promise.all(Array.from({ length: 8 }, () => adjust(admin, id, 25, key)));
    expect(results.map((r) => r.status).sort()).toEqual([200, 200, 200, 200, 200, 200, 200, 201]);
    expect(new Set(results.map((r) => r.body.transactionId as string)).size).toBe(1);
    expect(await balanceOf(target)).toBe(25);
    await expectLedgerConsistent(target.email);
  });

  it('una clave ya usada no sirve para ajustar a otro usuario', async () => {
    const admin = await adminUser();
    const a = await verifiedUser(app, mailer);
    const b = await verifiedUser(app, mailer);
    const key = randomUUID();
    expect((await adjust(admin, await userId(a.email), 5, key)).status).toBe(201);
    const reused = await adjust(admin, await userId(b.email), 5, key);
    expect(reused.status).toBe(409);
    expect(reused.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await balanceOf(b)).toBe(0);
  });

  it('valida el ajuste con Zod: entero, distinto de 0, con tope y motivo', async () => {
    const admin = await adminUser();
    const target = await verifiedUser(app, mailer);
    const id = await userId(target.email);
    const bad = [
      { amount: 1.5, note: 'Motivo', idempotencyKey: randomUUID() },
      { amount: 0, note: 'Motivo', idempotencyKey: randomUUID() },
      { amount: 100_001, note: 'Motivo', idempotencyKey: randomUUID() },
      { amount: 5, note: '  ', idempotencyKey: randomUUID() },
      { amount: 5, note: 'Motivo', idempotencyKey: 'no-es-uuid' },
      { amount: 5, note: 'Motivo', idempotencyKey: randomUUID(), extra: true },
    ];
    for (const body of bad) {
      const res = await post(admin, `/api/admin/users/${id}/adjustments`, body);
      expect(res.status).toBe(400);
    }
    expect(await balanceOf(target)).toBe(0);
  });

  it('404 si el usuario no existe', async () => {
    const admin = await adminUser();
    expect((await adjust(admin, randomUUID(), 5)).status).toBe(404);
  });

  it('el registro del admin no se puede editar ni borrar', async () => {
    const admin = await adminUser();
    const target = await verifiedUser(app, mailer);
    await adjust(admin, await userId(target.email), 5);
    const action = await prisma.adminAction.findFirstOrThrow({
      where: { adminId: await userId(admin.email) },
    });
    await expect(
      prisma.adminAction.update({ where: { id: action.id }, data: { note: 'cambiado' } }),
    ).rejects.toThrow();
    await expect(prisma.adminAction.delete({ where: { id: action.id } })).rejects.toThrow();
  });

  it('el registro se recorre de a páginas, de lo más nuevo a lo más viejo, sin repetir', async () => {
    const admin = await adminUser();
    const id = await userId((await verifiedUser(app, mailer)).email);
    for (let i = 0; i < 5; i++) expect((await adjust(admin, id, 1)).status).toBe(201);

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

  it('el registro filtra por varios objetivos a la vez (cuenta y perfil de fotógrafo)', async () => {
    const admin = await adminUser();
    const [a, b, c] = [
      await userId((await verifiedUser(app, mailer)).email),
      await userId((await verifiedUser(app, mailer)).email),
      await userId((await verifiedUser(app, mailer)).email),
    ];
    for (const id of [a, b, c]) expect((await adjust(admin, id, 1)).status).toBe(201);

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
    const imageId = await uploadImage(creator, 10);
    await buyCoins(buyer, 50);
    expect((await unlock(buyer, imageId)).status).toBe(201);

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
    const imageId = await uploadImage(creator, 30);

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
    await uploadImage(creator, 15);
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

describe('compras y paquetes', () => {
  it('lista compras y filtra por estado', async () => {
    const admin = await adminUser();
    const buyer = await verifiedUser(app, mailer);
    await buyCoins(buyer, 40);
    const res = await admin.agent.get(`/api/admin/purchases?status=PAID&q=${buyer.email}`);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ status: 'PAID', coins: 40 });
    expect((await admin.agent.get('/api/admin/purchases?status=RARO')).status).toBe(400);
  });

  it('filtra las compras para revisar: sin recuperar, devolución parcial y contracargo ganado', async () => {
    const admin = await adminUser();
    const buyer = await verifiedUser(app, mailer);
    const [partial, won, lost, normal] = [
      await buyCoins(buyer, 10),
      await buyCoins(buyer, 20),
      await buyCoins(buyer, 30),
      await buyCoins(buyer, 40),
    ];
    // Los estados los arma la pasarela (ver real-payments.test.ts); acá solo se lista.
    await prisma.coinPurchase.update({ where: { id: partial }, data: { refundedCents: 50 } });
    const reversed = { status: 'REFUNDED', refundedAt: new Date() } as const;
    await prisma.coinPurchase.update({
      where: { id: won },
      data: { ...reversed, disputeWonAt: new Date() },
    });
    await prisma.coinPurchase.update({
      where: { id: lost },
      data: { ...reversed, unrecoveredCoins: 5 },
    });

    const ids = async (review: string) => {
      const res = await admin.agent.get(`/api/admin/purchases?review=${review}&q=${buyer.email}`);
      expect(res.status).toBe(200);
      return (res.body.items as { id: string }[]).map((p) => p.id);
    };
    expect(await ids('partial_refund')).toEqual([partial]);
    expect(await ids('dispute_won')).toEqual([won]);
    expect(await ids('unrecovered')).toEqual([lost]);
    expect(await ids('partial_refund')).not.toContain(normal);

    const res = await admin.agent.get(`/api/admin/purchases?review=dispute_won&q=${buyer.email}`);
    expect(res.body.items[0]).toMatchObject({ refundedCents: 0, disputeWonAt: expect.any(String) });
    expect((await admin.agent.get('/api/admin/purchases?review=otra')).status).toBe(400);
  });

  it('la base no deja marcar un contracargo ganado en una compra acreditada', async () => {
    const buyer = await verifiedUser(app, mailer);
    const id = await buyCoins(buyer, 10);
    await expect(
      prisma.coinPurchase.update({ where: { id }, data: { disputeWonAt: new Date() } }),
    ).rejects.toThrow();
    await expect(
      prisma.coinPurchase.update({ where: { id }, data: { refundedCents: 100_000_000 } }),
    ).rejects.toThrow();
  });

  it('crea, edita y desactiva paquetes; el público solo ve los activos', async () => {
    const admin = await adminUser();
    const created = await post(admin, '/api/admin/packages', {
      name: 'Paquete admin',
      coins: 250,
      priceCents: 2_000_00,
      currency: 'ars',
      isActive: true,
      sortOrder: 5,
    });
    expect(created.status).toBe(201);
    expect(created.body.package.currency).toBe('ARS');
    const id = created.body.package.id as string;

    const publicList = async () =>
      ((await admin.agent.get('/api/coin-packages')).body.items as { id: string }[]).map(
        (p) => p.id,
      );
    expect(await publicList()).toContain(id);

    const off = await admin.agent
      .patch(`/api/admin/packages/${id}`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ isActive: false });
    expect(off.status).toBe(200);
    expect(await publicList()).not.toContain(id);
    // El registro dice qué cambió, en palabras.
    const log = await prisma.adminAction.findFirstOrThrow({
      where: { targetId: id, action: 'package.update' },
    });
    expect(log.note).toBe('estado: a la venta → pausado');

    const bad = await admin.agent
      .patch(`/api/admin/packages/${id}`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ priceCents: 10.5 });
    expect(bad.status).toBe(400);
  });

  it('en monedas sin centavos (JPY) el precio del paquete tiene que ser entero', async () => {
    const admin = await adminUser();
    const patch = (id: string, body: object) =>
      admin.agent
        .patch(`/api/admin/packages/${id}`)
        .set('X-CSRF-Token', admin.csrfToken)
        .send(body);

    const withCents = await post(admin, '/api/admin/packages', {
      name: 'Yenes',
      coins: 100,
      priceCents: 1500_50,
      currency: 'JPY',
      isActive: false,
      sortOrder: 0,
    });
    expect(withCents.status).toBe(400);

    const created = await post(admin, '/api/admin/packages', {
      name: 'Yenes',
      coins: 100,
      priceCents: 1500_00,
      currency: 'JPY',
      isActive: false,
      sortOrder: 0,
    });
    expect(created.status).toBe(201);
    const id = created.body.package.id as string;

    // Cambia solo el precio: la API lo revisa con la moneda guardada.
    const onlyPrice = await patch(id, { priceCents: 1600_50 });
    expect(onlyPrice.status).toBe(400);
    expect(onlyPrice.body.error.code).toBe('INVALID_PRICE_FOR_CURRENCY');

    // Un paquete en pesos con centavos no puede pasar a CLP sin cambiar el precio.
    const ars = await createPackage(100, 1000_50);
    expect((await patch(ars.id, { currency: 'CLP' })).status).toBe(400);
    expect((await patch(ars.id, { currency: 'CLP', priceCents: 1000_00 })).status).toBe(200);
  });

  it('cambiar el precio de un paquete no cambia una compra ya iniciada', async () => {
    const admin = await adminUser();
    const buyer = await verifiedUser(app, mailer);
    const pack = await createPackage(100, 1000);
    const start = await post(buyer, '/api/wallet/purchases', { packageId: pack.id });
    expect(start.status).toBe(201);

    await admin.agent
      .patch(`/api/admin/packages/${pack.id}`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ coins: 1, priceCents: 999_999 });
    const log = await prisma.adminAction.findFirstOrThrow({
      where: { targetId: pack.id, action: 'package.update' },
    });
    expect(log.note).toContain('precio: 10,00 ARS → 9999,99 ARS');

    const paid = await post(
      buyer,
      `/api/wallet/purchases/${start.body.purchase.id as string}/simulate`,
      {
        outcome: 'approved',
      },
    );
    expect(paid.body.purchase).toMatchObject({ coins: 100, priceCents: 1000 });
    expect(await balanceOf(buyer)).toBe(100);
  });
});
