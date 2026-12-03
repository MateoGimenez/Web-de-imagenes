import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buyCoins, unlock, uploadImage } from './coins-helpers.js';
import { createTestApp, prisma, verifiedCreator, verifiedUser } from './helpers.js';

interface CreatorItem {
  handle: string;
  imageCount: number;
}

/** Recorre todas las páginas de GET /api/creators (otros archivos de test también crean creadores). */
async function allListedCreators(app: ReturnType<typeof createTestApp>['app']) {
  const items: CreatorItem[] = [];
  let cursor: string | null = null;
  do {
    const query: string = cursor ? `?limit=48&cursor=${cursor}` : '?limit=48';
    const res = await request(app).get(`/api/creators${query}`);
    expect(res.status).toBe(200);
    const body = res.body as { items: CreatorItem[]; nextCursor: string | null };
    items.push(...body.items);
    cursor = body.nextCursor;
  } while (cursor);
  return items;
}

describe('GET /api/creators (listado público)', () => {
  it('lista solo creadores activos con fotos publicadas, sin datos privados', async () => {
    const { app, mailer } = createTestApp();
    const withImages = await verifiedCreator(app, mailer);
    await uploadImage(withImages);
    const empty = await verifiedCreator(app, mailer);
    const inactive = await verifiedCreator(app, mailer);
    await uploadImage(inactive);
    await prisma.creatorProfile.update({
      where: { handle: inactive.handle },
      data: { isActive: false },
    });

    const listed = await allListedCreators(app);
    const handles = listed.map((c) => c.handle);
    expect(handles).toContain(withImages.handle);
    expect(handles).not.toContain(empty.handle);
    expect(handles).not.toContain(inactive.handle);

    const item = listed.find((c) => c.handle === withImages.handle);
    expect(item).toMatchObject({ imageCount: 1 });
    expect(Object.keys(item ?? {}).sort()).toEqual(
      ['avatarUrl', 'bio', 'coverUrl', 'displayName', 'handle', 'imageCount'].sort(),
    );
  });

  it('pagina con cursor y valida el límite', async () => {
    const { app, mailer } = createTestApp();
    for (let i = 0; i < 2; i++) await uploadImage(await verifiedCreator(app, mailer));

    const first = await request(app).get('/api/creators?limit=1');
    expect(first.status).toBe(200);
    expect(first.body.items).toHaveLength(1);
    expect(first.body.nextCursor).toEqual(expect.any(String));

    const second = await request(app).get(`/api/creators?limit=1&cursor=${first.body.nextCursor}`);
    expect(second.body.items[0].handle).not.toBe(first.body.items[0].handle);

    expect((await request(app).get('/api/creators?limit=500')).status).toBe(400);
  });
});

describe('GET /api/unlocks (mis fotos)', () => {
  it('exige sesión', async () => {
    const { app } = createTestApp();
    expect((await request(app).get('/api/unlocks')).status).toBe(401);
  });

  it('devuelve solo lo que desbloqueó el usuario, con lo que pagó, incluso si después se ocultó', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const bought = await uploadImage(creator, 7);
    const hiddenLater = await uploadImage(creator, 5);
    const notBought = await uploadImage(creator, 3);

    const buyer = await verifiedUser(app, mailer);
    await buyCoins(buyer, 50);
    expect((await unlock(buyer, bought)).status).toBe(201);
    expect((await unlock(buyer, hiddenLater)).status).toBe(201);

    // El creador oculta una y cambia el precio de la otra: lo pagado no cambia.
    await creator.agent
      .patch(`/api/creator/images/${hiddenLater}`)
      .set('X-CSRF-Token', creator.csrfToken)
      .send({ status: 'HIDDEN' });
    await creator.agent
      .patch(`/api/creator/images/${bought}`)
      .set('X-CSRF-Token', creator.csrfToken)
      .send({ priceCoins: 99 });

    const res = await buyer.agent.get('/api/unlocks');
    expect(res.status).toBe(200);
    const items = res.body.items as {
      paidCoins: number;
      image: { id: string; access: string; priceCoins: number };
    }[];
    expect(items.map((i) => i.image.id).sort()).toEqual([bought, hiddenLater].sort());
    expect(items.map((i) => i.image.id)).not.toContain(notBought);
    expect(items.every((i) => i.image.access === 'unlocked')).toBe(true);
    const boughtItem = items.find((i) => i.image.id === bought);
    expect(boughtItem).toMatchObject({ paidCoins: 7, image: { priceCoins: 99 } });
    // Nunca expone la clave del original.
    expect(JSON.stringify(res.body)).not.toContain('originals/');

    // Otro usuario no ve las compras ajenas.
    const other = await verifiedUser(app, mailer);
    expect((await other.agent.get('/api/unlocks')).body.items).toEqual([]);
  });

  it('excluye las imágenes retiradas por moderación', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const imageId = await uploadImage(creator, 2);
    const buyer = await verifiedUser(app, mailer);
    await buyCoins(buyer, 10);
    await unlock(buyer, imageId);
    await prisma.image.update({ where: { id: imageId }, data: { status: 'REMOVED' } });

    expect((await buyer.agent.get('/api/unlocks')).body.items).toEqual([]);
  });
});

describe('GET /api/creator/stats (resumen de ventas)', () => {
  it('exige perfil de creador', async () => {
    const { app, mailer } = createTestApp();
    const user = await verifiedUser(app, mailer);
    expect((await user.agent.get('/api/creator/stats')).status).toBe(403);
  });

  it('suma ventas, comisión y neto a partir de los desbloqueos', async () => {
    const { app, mailer } = createTestApp(); // comisión de test: 20 %
    const creator = await verifiedCreator(app, mailer);
    const empty = await creator.agent.get('/api/creator/stats');
    expect(empty.body.stats).toEqual({
      salesCount: 0,
      grossCoins: 0,
      feeCoins: 0,
      netCoins: 0,
      feePercent: 20,
    });

    const a = await uploadImage(creator, 10); // comisión 2
    const b = await uploadImage(creator, 7); // comisión 1 (redondeo hacia abajo)
    const buyer1 = await verifiedUser(app, mailer);
    const buyer2 = await verifiedUser(app, mailer);
    await buyCoins(buyer1, 50);
    await buyCoins(buyer2, 50);
    await unlock(buyer1, a);
    await unlock(buyer1, b);
    await unlock(buyer2, a);
    await unlock(buyer2, a); // repetido: no es una venta nueva

    const res = await creator.agent.get('/api/creator/stats');
    expect(res.status).toBe(200);
    expect(res.body.stats).toEqual({
      salesCount: 3,
      grossCoins: 27,
      feeCoins: 5,
      netCoins: 22,
      feePercent: 20,
    });
  });
});
