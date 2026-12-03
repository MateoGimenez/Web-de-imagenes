import { pino } from 'pino';
import { describe, expect, it } from 'vitest';
import { createPreviewCdnService } from '../src/modules/images/preview-cdn.service.js';
import { buyCoins, unlock, uploadImage } from './coins-helpers.js';
import {
  CDN_BASE_URL,
  createTestApp,
  MemoryBucket,
  prisma,
  verifiedCreator,
  verifiedUser,
} from './helpers.js';

type LoggedIn = Awaited<ReturnType<typeof verifiedUser>>;

/** App con CDN (bucket en memoria). `publicBaseUrl: null` = CDN apagándose. */
function cdnApp(publicBaseUrl: string | null = CDN_BASE_URL) {
  const bucket = new MemoryBucket();
  const testApp = createTestApp({ previewCdn: { bucket, publicBaseUrl } });
  const service = createPreviewCdnService({
    prisma,
    storage: testApp.storage,
    cdn: { bucket, publicBaseUrl },
    logger: pino({ level: 'silent' }),
  });
  return { ...testApp, bucket, service };
}

const imageRow = (id: string) => prisma.image.findUniqueOrThrow({ where: { id } });

/** Id del perfil de creador (para limitar el mantenimiento a sus fotos: la base es compartida). */
async function creatorIdOf(handle: string): Promise<string> {
  const profile = await prisma.creatorProfile.findUniqueOrThrow({ where: { handle } });
  return profile.id;
}

function post(user: LoggedIn, url: string, body: object) {
  return user.agent.post(url).set('X-CSRF-Token', user.csrfToken).send(body);
}

function patchImage(user: LoggedIn, id: string, body: object) {
  return user.agent
    .patch(`/api/creator/images/${id}`)
    .set('X-CSRF-Token', user.csrfToken)
    .send(body);
}

async function adminOf(app: ReturnType<typeof cdnApp>) {
  const admin = await verifiedUser(app.app, app.mailer);
  await prisma.user.update({ where: { email: admin.email }, data: { role: 'ADMIN' } });
  return admin;
}

describe('CDN de vistas previas', () => {
  it('copia SOLO la miniatura y la vista previa protegidas de una foto de pago', async () => {
    const t = cdnApp();
    const creator = await verifiedCreator(t.app, t.mailer);
    const id = await uploadImage(creator, 10);

    const row = await imageRow(id);
    expect(row.cdnPreviews).toBe(true);
    expect([...t.bucket.objects.keys()].sort()).toEqual(
      [row.previewKey, row.thumbKey].sort() as string[],
    );
    // Nunca el original ni la miniatura limpia.
    expect(t.bucket.objects.has(row.originalKey)).toBe(false);
    expect(t.bucket.objects.has(row.cleanThumbKey ?? '')).toBe(false);

    // Un visitante recibe las URLs del CDN.
    const visitor = await verifiedUser(t.app, t.mailer);
    const res = await visitor.agent.get(`/api/images/${id}`);
    expect(res.body.image.thumbUrl).toBe(`${CDN_BASE_URL}/${row.thumbKey ?? ''}`);
    expect(res.body.image.previewUrl).toBe(`${CDN_BASE_URL}/${row.previewKey ?? ''}`);
  });

  it('la miniatura limpia de quien compró y el original siguen firmados (nunca por el CDN)', async () => {
    const t = cdnApp();
    const creator = await verifiedCreator(t.app, t.mailer);
    const buyer = await verifiedUser(t.app, t.mailer);
    const id = await uploadImage(creator, 10);
    await buyCoins(buyer, 50);
    expect((await unlock(buyer, id)).status).toBe(201);

    const res = await buyer.agent.get(`/api/images/${id}`);
    expect(res.body.image.thumbUrl).not.toContain(CDN_BASE_URL);
    expect(res.body.image.thumbUrl).toContain('sig=');
    // La vista previa (protegida) sí puede salir del CDN.
    expect(res.body.image.previewUrl).toContain(CDN_BASE_URL);

    const original = await buyer.agent.get(`/api/images/${id}/original`);
    expect(original.body.url).not.toContain(CDN_BASE_URL);

    const mine = await creator.agent.get('/api/creator/images');
    const own = (mine.body.items as { id: string; thumbUrl: string }[]).find((i) => i.id === id);
    expect(own?.thumbUrl).not.toContain(CDN_BASE_URL);
  });

  it('las fotos gratis no van al CDN', async () => {
    const t = cdnApp();
    const creator = await verifiedCreator(t.app, t.mailer);
    const id = await uploadImage(creator);
    expect((await imageRow(id)).cdnPreviews).toBe(false);
    expect(t.bucket.objects.size).toBe(0);
    const res = await (await verifiedUser(t.app, t.mailer)).agent.get(`/api/images/${id}`);
    expect(res.body.image.previewUrl).not.toContain(CDN_BASE_URL);
  });

  it('ocultar la saca del CDN y volver a publicarla la copia de nuevo', async () => {
    const t = cdnApp();
    const creator = await verifiedCreator(t.app, t.mailer);
    const id = await uploadImage(creator, 10);

    expect((await patchImage(creator, id, { status: 'HIDDEN' })).status).toBe(200);
    expect((await imageRow(id)).cdnPreviews).toBe(false);
    expect(t.bucket.objects.size).toBe(0);

    expect((await patchImage(creator, id, { status: 'PUBLISHED' })).status).toBe(200);
    expect((await imageRow(id)).cdnPreviews).toBe(true);
    expect(t.bucket.objects.size).toBe(2);
  });

  it('pasar a gratis borra las copias protegidas; pasar a pago copia las nuevas', async () => {
    const t = cdnApp();
    const creator = await verifiedCreator(t.app, t.mailer);
    const id = await uploadImage(creator, 10);

    expect((await patchImage(creator, id, { isPaid: false })).status).toBe(200);
    const free = await imageRow(id);
    expect(free.cdnPreviews).toBe(false);
    expect(t.bucket.objects.size).toBe(0);

    expect((await patchImage(creator, id, { isPaid: true, priceCoins: 5 })).status).toBe(200);
    const paid = await imageRow(id);
    expect(paid.cdnPreviews).toBe(true);
    expect([...t.bucket.objects.keys()].sort()).toEqual(
      [paid.previewKey, paid.thumbKey].sort() as string[],
    );
  });

  it('borrar la foto borra sus copias', async () => {
    const t = cdnApp();
    const creator = await verifiedCreator(t.app, t.mailer);
    const id = await uploadImage(creator, 10);
    const res = await creator.agent
      .delete(`/api/creator/images/${id}`)
      .set('X-CSRF-Token', creator.csrfToken);
    expect(res.status).toBe(204);
    expect(t.bucket.objects.size).toBe(0);
  });

  it('retirar por moderación y suspender al fotógrafo sacan las fotos del CDN', async () => {
    const t = cdnApp();
    const admin = await adminOf(t);
    const creator = await verifiedCreator(t.app, t.mailer);
    const removed = await uploadImage(creator, 10);
    const other = await uploadImage(creator, 10);
    expect(t.bucket.objects.size).toBe(4);

    const res = await post(admin, `/api/admin/images/${removed}/moderation`, {
      action: 'remove',
      note: 'Contenido denunciado',
    });
    expect(res.status).toBe(204);
    expect((await imageRow(removed)).cdnPreviews).toBe(false);
    expect(t.bucket.objects.size).toBe(2);

    const profile = await prisma.creatorProfile.findUniqueOrThrow({
      where: { handle: creator.handle },
    });
    const suspend = await post(admin, `/api/admin/creators/${profile.id}/status`, {
      isActive: false,
      note: 'Fotos de terceros',
    });
    expect(suspend.status).toBe(204);
    expect((await imageRow(other)).cdnPreviews).toBe(false);
    expect(t.bucket.objects.size).toBe(0);

    // Al reactivarlo vuelve la publicada (la retirada no).
    await post(admin, `/api/admin/creators/${profile.id}/status`, {
      isActive: true,
      note: 'Revisado',
    });
    expect((await imageRow(other)).cdnPreviews).toBe(true);
    expect((await imageRow(removed)).cdnPreviews).toBe(false);
  });

  it('si el CDN falla, la subida funciona igual y el mantenimiento lo corrige después', async () => {
    const t = cdnApp();
    const creator = await verifiedCreator(t.app, t.mailer);
    t.bucket.failNext = 1;
    const id = await uploadImage(creator, 10);
    expect((await imageRow(id)).cdnPreviews).toBe(false);

    const creatorId = await creatorIdOf(creator.handle);
    expect(await t.service.reconcile({ creatorId })).toEqual({
      published: 1,
      unpublished: 0,
      failed: 0,
      lastId: null,
    });
    expect((await imageRow(id)).cdnPreviews).toBe(true);

    // Ocultarla con el CDN caído: la marca queda (las copias siguen ahí) y se reintenta.
    t.bucket.failNext = 1;
    expect((await patchImage(creator, id, { status: 'HIDDEN' })).status).toBe(200);
    expect((await imageRow(id)).cdnPreviews).toBe(true);
    await t.service.reconcile({ creatorId });
    expect((await imageRow(id)).cdnPreviews).toBe(false);
    expect(t.bucket.objects.size).toBe(0);
  });

  it('avanza de a tandas: una foto que falla siempre no tapa a las demás', async () => {
    const t = cdnApp();
    const creator = await verifiedCreator(t.app, t.mailer);
    const broken = await uploadImage(creator, 10);
    const ok = await uploadImage(creator, 10);
    // Las dos quedan sin copiar; a la primera le falta el archivo privado.
    await prisma.image.updateMany({
      where: { id: { in: [broken, ok] } },
      data: { cdnPreviews: false },
    });
    t.bucket.objects.clear();
    const [first, second] = [broken, ok].sort();
    const row = await imageRow(first ?? '');
    await t.storage.delete([row.thumbKey ?? '']);

    const creatorId = await creatorIdOf(creator.handle);
    const page1 = await t.service.reconcile({ creatorId, limit: 1 });
    expect(page1).toMatchObject({ failed: 1, lastId: first });
    const page2 = await t.service.reconcile({ creatorId, limit: 1, afterId: page1.lastId ?? '' });
    expect(page2).toMatchObject({ published: 1, lastId: second });
    expect((await imageRow(second ?? '')).cdnPreviews).toBe(true);
  });

  it('sin URL pública (CDN apagándose) no publica nada y vacía el bucket', async () => {
    const on = cdnApp();
    const creator = await verifiedCreator(on.app, on.mailer);
    const id = await uploadImage(creator, 10);
    expect(on.bucket.objects.size).toBe(2);

    // Misma base y mismo bucket, pero sin CDN_PREVIEWS_PUBLIC_URL.
    const draining = createPreviewCdnService({
      prisma,
      storage: on.storage,
      cdn: { bucket: on.bucket, publicBaseUrl: null },
      logger: pino({ level: 'silent' }),
    });
    expect(draining.publicBaseUrl).toBeNull();
    const result = await draining.reconcile({ creatorId: await creatorIdOf(creator.handle) });
    expect(result.unpublished).toBe(1);
    expect((await imageRow(id)).cdnPreviews).toBe(false);
    expect(on.bucket.objects.size).toBe(0);
  });

  it('sin CDN configurado todo sigue con URLs firmadas', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const id = await uploadImage(creator, 10);
    expect((await imageRow(id)).cdnPreviews).toBe(false);
    const res = await (await verifiedUser(app, mailer)).agent.get(`/api/images/${id}`);
    expect(res.body.image.previewUrl).toContain('sig=');
  });

  it('la base impide marcar en el CDN una foto gratis', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const id = await uploadImage(creator);
    await expect(
      prisma.image.update({ where: { id }, data: { cdnPreviews: true } }),
    ).rejects.toThrow();
  });
});
