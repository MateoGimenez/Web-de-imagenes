import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buyPhotos, uploadImage } from './orders-helpers.js';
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
    const bought = await uploadImage(creator, 70000);
    const hiddenLater = await uploadImage(creator, 50000);
    const notBought = await uploadImage(creator, 30000);

    // Pedidos de a una foto: los descuentos por cantidad son de todo el sitio y otro archivo
    // de tests los cambia mientras este corre.
    const buyer = await verifiedUser(app, mailer);
    const order = await buyPhotos(buyer, [bought]);
    await buyPhotos(buyer, [hiddenLater]);

    // El creador oculta una y cambia el precio de la otra: lo pagado no cambia.
    await creator.agent
      .patch(`/api/creator/images/${hiddenLater}`)
      .set('X-CSRF-Token', creator.csrfToken)
      .send({ status: 'HIDDEN' });
    await creator.agent
      .patch(`/api/creator/images/${bought}`)
      .set('X-CSRF-Token', creator.csrfToken)
      .send({ priceCents: 99000 });

    const res = await buyer.agent.get('/api/unlocks');
    expect(res.status).toBe(200);
    const items = res.body.items as {
      paidCents: number;
      currency: string;
      orderId: string | null;
      image: { id: string; access: string; priceCents: number };
    }[];
    expect(items.map((i) => i.image.id).sort()).toEqual([bought, hiddenLater].sort());
    expect(items.map((i) => i.image.id)).not.toContain(notBought);
    expect(items.every((i) => i.image.access === 'unlocked')).toBe(true);
    const boughtItem = items.find((i) => i.image.id === bought);
    expect(boughtItem).toMatchObject({
      paidCents: 70000,
      currency: 'ARS',
      orderId: order.id,
      image: { priceCents: 99000 },
    });
    // Nunca expone la clave del original.
    expect(JSON.stringify(res.body)).not.toContain('originals/');

    // Otro usuario no ve las compras ajenas.
    const other = await verifiedUser(app, mailer);
    expect((await other.agent.get('/api/unlocks')).body.items).toEqual([]);
  });

  it('excluye las imágenes retiradas por moderación', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const imageId = await uploadImage(creator, 20000);
    const buyer = await verifiedUser(app, mailer);
    await buyPhotos(buyer, [imageId]);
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

  it('suma fotos vendidas, pedidos y lo cobrado a partir de los pedidos pagados', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const empty = await creator.agent.get('/api/creator/stats');
    expect(empty.body.stats).toEqual({
      salesCount: 0,
      ordersCount: 0,
      revenueCents: 0,
      last30DaysCents: 0,
      currency: 'ARS',
    });

    const a = await uploadImage(creator, 100000);
    const b = await uploadImage(creator, 70000);
    const buyer1 = await verifiedUser(app, mailer);
    const buyer2 = await verifiedUser(app, mailer);
    await buyPhotos(buyer1, [a]);
    await buyPhotos(buyer1, [b]);
    await buyPhotos(buyer2, [a]);
    // Ya es suya: no hay nada para cobrar ni es una venta nueva.
    const again = await buyer2.agent
      .post('/api/orders')
      .set('X-CSRF-Token', buyer2.csrfToken)
      .send({ imageIds: [a] });
    expect(again.status).toBe(409);

    // Un pedido viejo cuenta en el total pero no en los últimos 30 días.
    const old = await prisma.unlock.findFirstOrThrow({
      where: { imageId: b, user: { email: buyer1.email } },
    });
    await prisma.unlock.update({
      where: { id: old.id },
      data: { createdAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000) },
    });

    const res = await creator.agent.get('/api/creator/stats');
    expect(res.status).toBe(200);
    expect(res.body.stats).toEqual({
      salesCount: 3,
      ordersCount: 3,
      revenueCents: 270000,
      last30DaysCents: 200000,
      currency: 'ARS',
    });
  });
});

describe('evento oculto en "Mis fotos" y en el historial de compras', () => {
  it('sigue mostrando el evento, pero sin enlace (abrirlo daría 404)', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const album = await creator.agent
      .post('/api/creator/albums')
      .set('X-CSRF-Token', creator.csrfToken)
      .send({ title: `Final ${String(Date.now())}`, priceCents: 50000 });
    const albumId = album.body.album.id as string;
    const slug = album.body.album.slug as string;
    const imageId = await uploadImage(creator, undefined, { albumId, paid: true });
    const buyer = await verifiedUser(app, mailer);
    await buyPhotos(buyer, [imageId]);

    const eventOf = async () => {
      const unlocks = await buyer.agent.get('/api/unlocks');
      const orders = await buyer.agent.get('/api/orders');
      return {
        album: unlocks.body.items[0].album as { slug: string; isPublic: boolean },
        albumSlug: orders.body.items[0].items[0].albumSlug as string | null,
      };
    };
    expect(await eventOf()).toEqual({
      album: expect.objectContaining({ slug, isPublic: true }),
      albumSlug: slug,
    });

    await creator.agent
      .patch(`/api/creator/albums/${albumId}`)
      .set('X-CSRF-Token', creator.csrfToken)
      .send({ isVisible: false });
    expect((await request(app).get(`/api/albums/${slug}`)).status).toBe(404);
    expect(await eventOf()).toEqual({
      album: expect.objectContaining({ slug, isPublic: false }),
      albumSlug: null,
    });
  });
});
