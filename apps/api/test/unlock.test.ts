import { describe, expect, it } from 'vitest';
import {
  balanceOf,
  buyCoins,
  expectLedgerConsistent,
  unlock,
  uploadImage,
} from './coins-helpers.js';
import {
  createAgent,
  createTestApp,
  generousLimits,
  prisma,
  verifiedCreator,
  verifiedUser,
} from './helpers.js';

async function setup(options: { feePercent?: number } = {}) {
  const ctx = createTestApp({
    config: { coins: { platformFeePercent: options.feePercent ?? 20 } },
  });
  const creator = await verifiedCreator(ctx.app, ctx.mailer);
  const buyer = await verifiedUser(ctx.app, ctx.mailer);
  return { ...ctx, creator, buyer };
}

const movementsOf = (email: string) =>
  prisma.coinTransaction.findMany({
    where: { wallet: { user: { email } } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { type: true, amount: true, balanceAfter: true },
  });

describe('desbloqueo de imágenes', () => {
  it('cobra al comprador, paga al creador menos la comisión y da acceso al original', async () => {
    const { buyer, creator } = await setup({ feePercent: 20 });
    const imageId = await uploadImage(creator, 50);
    await buyCoins(buyer, 120);

    expect((await buyer.agent.get(`/api/images/${imageId}/original`)).status).toBe(403);

    const res = await unlock(buyer, imageId);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      imageId,
      chargedCoins: 50,
      balanceCoins: 70,
      alreadyUnlocked: false,
    });

    expect(await balanceOf(buyer)).toBe(70);
    expect(await balanceOf(creator)).toBe(40); // 50 - 20 % de comisión
    expect(await movementsOf(buyer.email)).toEqual([
      { type: 'PURCHASE', amount: 120, balanceAfter: 120 },
      { type: 'UNLOCK_SPEND', amount: -50, balanceAfter: 70 },
    ]);
    expect(await movementsOf(creator.email)).toEqual([
      { type: 'UNLOCK_EARN', amount: 50, balanceAfter: 50 },
      { type: 'FEE', amount: -10, balanceAfter: 40 },
    ]);

    const row = await prisma.unlock.findFirstOrThrow({ where: { imageId } });
    expect(row).toMatchObject({ priceCoins: 50, feeCoins: 10 });

    const original = await buyer.agent.get(`/api/images/${imageId}/original`);
    expect(original.status).toBe(200);
    expect((await buyer.agent.get(`/api/images/${imageId}`)).body.image.access).toBe('unlocked');

    await expectLedgerConsistent(buyer.email);
    await expectLedgerConsistent(creator.email);
  });

  it('es idempotente: desbloquear dos veces cobra una sola vez', async () => {
    const { buyer, creator } = await setup();
    const imageId = await uploadImage(creator, 30);
    await buyCoins(buyer, 100);

    expect((await unlock(buyer, imageId)).status).toBe(201);
    const again = await unlock(buyer, imageId);
    expect(again.status).toBe(200);
    expect(again.body).toEqual({
      imageId,
      chargedCoins: 0,
      balanceCoins: 70,
      alreadyUnlocked: true,
    });
    expect(await balanceOf(buyer)).toBe(70);
    expect(await prisma.unlock.count({ where: { imageId } })).toBe(1);
  });

  it('con muchos pedidos simultáneos de la misma imagen cobra exactamente una vez', async () => {
    const { buyer, creator } = await setup({ feePercent: 20 });
    const imageId = await uploadImage(creator, 25);
    await buyCoins(buyer, 100);

    const results = await Promise.all(Array.from({ length: 8 }, () => unlock(buyer, imageId)));
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([200, 200, 200, 200, 200, 200, 200, 201]);

    expect(await balanceOf(buyer)).toBe(75);
    expect(await balanceOf(creator)).toBe(20);
    expect(await prisma.unlock.count({ where: { imageId } })).toBe(1);
    await expectLedgerConsistent(buyer.email);
    await expectLedgerConsistent(creator.email);
  });

  it('con saldo para una sola imagen, dos desbloqueos simultáneos: solo uno pasa', async () => {
    const { buyer, creator } = await setup();
    const first = await uploadImage(creator, 60);
    const second = await uploadImage(creator, 60);
    await buyCoins(buyer, 100);

    const [a, b] = await Promise.all([unlock(buyer, first), unlock(buyer, second)]);
    expect([a.status, b.status].sort()).toEqual([201, 402]);
    expect(await balanceOf(buyer)).toBe(40);
    await expectLedgerConsistent(buyer.email);
  });

  it('desbloqueos cruzados entre dos creadores al mismo tiempo no se traban', async () => {
    const { app, mailer } = await setup();
    const alice = await verifiedCreator(app, mailer);
    const bob = await verifiedCreator(app, mailer);
    const aliceImages = await Promise.all([1, 2, 3].map(() => uploadImage(alice, 5)));
    const bobImages = await Promise.all([1, 2, 3].map(() => uploadImage(bob, 5)));
    await buyCoins(alice, 100);
    await buyCoins(bob, 100);

    const results = await Promise.all([
      ...bobImages.map((id) => unlock(alice, id)),
      ...aliceImages.map((id) => unlock(bob, id)),
    ]);
    expect(results.every((r) => r.status === 201)).toBe(true);
    // Cada uno gastó 15 y ganó 15 - 3 de comisión (1 por imagen de 5 coins al 20 %).
    expect(await balanceOf(alice)).toBe(97);
    expect(await balanceOf(bob)).toBe(97);
    await expectLedgerConsistent(alice.email);
    await expectLedgerConsistent(bob.email);
  });

  it('sin saldo suficiente responde 402 y no toca nada', async () => {
    const { buyer, creator } = await setup();
    const imageId = await uploadImage(creator, 50);
    await buyCoins(buyer, 49);

    const res = await unlock(buyer, imageId);
    expect(res.status).toBe(402);
    expect(res.body.error.code).toBe('INSUFFICIENT_COINS');
    expect(await balanceOf(buyer)).toBe(49);
    expect(await balanceOf(creator)).toBe(0);
    expect(await prisma.unlock.count({ where: { imageId } })).toBe(0);
    expect((await movementsOf(buyer.email)).length).toBe(1); // solo la compra
  });

  it('un usuario sin wallet (nunca compró) recibe 402', async () => {
    const { buyer, creator } = await setup();
    const imageId = await uploadImage(creator, 1);
    expect((await unlock(buyer, imageId)).status).toBe(402);
  });

  it('con comisión 0 % el creador recibe todo y no hay movimiento de comisión', async () => {
    const { buyer, creator } = await setup({ feePercent: 0 });
    const imageId = await uploadImage(creator, 7);
    await buyCoins(buyer, 7);

    expect((await unlock(buyer, imageId)).status).toBe(201);
    expect(await balanceOf(buyer)).toBe(0);
    expect(await movementsOf(creator.email)).toEqual([
      { type: 'UNLOCK_EARN', amount: 7, balanceAfter: 7 },
    ]);
  });

  it('cobra el precio vigente, aunque el creador lo haya cambiado', async () => {
    const { buyer, creator } = await setup();
    const imageId = await uploadImage(creator, 10);
    await creator.agent
      .patch(`/api/creator/images/${imageId}`)
      .set('X-CSRF-Token', creator.csrfToken)
      .send({ priceCoins: 40 });
    await buyCoins(buyer, 100);

    expect((await unlock(buyer, imageId)).body.chargedCoins).toBe(40);
  });

  it('rechaza imágenes gratis, propias, ocultas o inexistentes', async () => {
    const { buyer, creator } = await setup();
    await buyCoins(buyer, 100);
    await buyCoins(creator, 100);
    const free = await uploadImage(creator);
    const paid = await uploadImage(creator, 10);
    const hidden = await uploadImage(creator, 10);
    await creator.agent
      .patch(`/api/creator/images/${hidden}`)
      .set('X-CSRF-Token', creator.csrfToken)
      .send({ status: 'HIDDEN' });

    expect((await unlock(buyer, free)).body.error.code).toBe('IMAGE_IS_FREE');
    expect((await unlock(creator, paid)).body.error.code).toBe('CANNOT_UNLOCK_OWN');
    expect((await unlock(buyer, hidden)).status).toBe(404);
    expect((await unlock(buyer, '00000000-0000-7000-8000-000000000000')).status).toBe(404);
    expect((await unlock(buyer, 'no-es-un-uuid')).status).toBe(404);
    expect(await balanceOf(buyer)).toBe(100);
    expect(await balanceOf(creator)).toBe(100);
  });

  it('quien ya pagó una imagen que después se ocultó no paga de nuevo', async () => {
    const { buyer, creator } = await setup();
    const imageId = await uploadImage(creator, 10);
    await buyCoins(buyer, 10);
    await unlock(buyer, imageId);
    await creator.agent
      .patch(`/api/creator/images/${imageId}`)
      .set('X-CSRF-Token', creator.csrfToken)
      .send({ status: 'HIDDEN' });

    const res = await unlock(buyer, imageId);
    expect(res.status).toBe(200);
    expect(res.body.alreadyUnlocked).toBe(true);
    expect((await buyer.agent.get(`/api/images/${imageId}/original`)).status).toBe(200);
  });

  it('exige sesión, email confirmado y token CSRF', async () => {
    const { app, mailer, creator } = await setup();
    const imageId = await uploadImage(creator, 10);

    const visitor = await createAgent(app);
    const visitorRes = await visitor.agent
      .post(`/api/images/${imageId}/unlock`)
      .set('X-CSRF-Token', visitor.csrfToken);
    expect(visitorRes.status).toBe(401);

    const user = await verifiedUser(app, mailer);
    const noCsrf = await user.agent.post(`/api/images/${imageId}/unlock`);
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe('CSRF_INVALID');

    await prisma.user.update({ where: { email: user.email }, data: { emailVerifiedAt: null } });
    const unverified = await unlock(user, imageId);
    expect(unverified.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('tiene rate limit por usuario', async () => {
    const { app, mailer } = createTestApp({
      config: { rateLimits: generousLimits({ unlockPerUser: { windowMs: 60_000, limit: 2 } }) },
    });
    const creator = await verifiedCreator(app, mailer);
    const buyer = await verifiedUser(app, mailer);
    const imageId = await uploadImage(creator, 10);

    expect((await unlock(buyer, imageId)).status).toBe(402);
    expect((await unlock(buyer, imageId)).status).toBe(402);
    expect((await unlock(buyer, imageId)).status).toBe(429);
  });

  it('el libro contable rechaza editar o borrar movimientos', async () => {
    const { buyer } = await setup();
    await buyCoins(buyer, 10);
    const tx = await prisma.coinTransaction.findFirstOrThrow({
      where: { wallet: { user: { email: buyer.email } } },
    });
    await expect(
      prisma.coinTransaction.update({ where: { id: tx.id }, data: { amount: 1_000_000 } }),
    ).rejects.toThrow();
    await expect(prisma.coinTransaction.delete({ where: { id: tx.id } })).rejects.toThrow();
  });
});
