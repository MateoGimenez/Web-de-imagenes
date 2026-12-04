import { describe, expect, it } from 'vitest';
import {
  balanceOf,
  buyCoins,
  expectLedgerConsistent,
  unlock,
  unlockBatch,
  uploadImage,
} from './coins-helpers.js';
import { createTestApp, prisma, verifiedCreator, verifiedUser } from './helpers.js';

async function setup() {
  const ctx = createTestApp({ config: { coins: { platformFeePercent: 20 } } });
  const creator = await verifiedCreator(ctx.app, ctx.mailer);
  const buyer = await verifiedUser(ctx.app, ctx.mailer);
  return { ...ctx, creator, buyer };
}

describe('carrito: desbloqueo de varias fotos', () => {
  it('cobra todas las fotos en un solo pedido y paga al creador cada una', async () => {
    const { buyer, creator } = await setup();
    const a = await uploadImage(creator, 20);
    const b = await uploadImage(creator, 30);
    await buyCoins(buyer, 100);

    const res = await unlockBatch(buyer, [a, b, a]);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      unlocked: [a, b],
      alreadyUnlocked: [],
      skipped: [],
      chargedCoins: 50,
      balanceCoins: 50,
    });
    expect(await balanceOf(buyer)).toBe(50);
    expect(await balanceOf(creator)).toBe(40); // 50 - 20 % de comisión
    expect(await prisma.unlock.count({ where: { imageId: { in: [a, b] } } })).toBe(2);
    await expectLedgerConsistent(buyer.email);
    await expectLedgerConsistent(creator.email);
  });

  it('si el saldo no alcanza para todas, no cobra ninguna y dice cuánto falta', async () => {
    const { buyer, creator } = await setup();
    const a = await uploadImage(creator, 40);
    const b = await uploadImage(creator, 40);
    await buyCoins(buyer, 50);

    const res = await unlockBatch(buyer, [a, b]);
    expect(res.status).toBe(402);
    expect(res.body.error.code).toBe('INSUFFICIENT_COINS');
    expect(res.body.error.message).toContain('30 coins');
    expect(await balanceOf(buyer)).toBe(50);
    expect(await prisma.unlock.count({ where: { imageId: { in: [a, b] } } })).toBe(0);
  });

  it('no cobra de nuevo las que ya tenías y saltea las gratis', async () => {
    const { buyer, creator } = await setup();
    const owned = await uploadImage(creator, 10);
    const paid = await uploadImage(creator, 15);
    const free = await uploadImage(creator);
    await buyCoins(buyer, 100);
    expect((await unlock(buyer, owned)).status).toBe(201);

    const res = await unlockBatch(buyer, [owned, paid, free]);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      unlocked: [paid],
      alreadyUnlocked: [owned],
      skipped: [free],
      chargedCoins: 15,
      balanceCoins: 75,
    });
  });

  it('valida el cuerpo', async () => {
    const { buyer } = await setup();
    expect((await unlockBatch(buyer, [])).status).toBe(400);
    expect((await unlockBatch(buyer, ['no-es-uuid'])).status).toBe(400);
  });
});
