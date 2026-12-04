import { readdirSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  type Agent,
  createAgent,
  createTestApp,
  generousLimits,
  prisma,
  storageDir,
  verifiedCreator,
  verifiedUser,
} from './helpers.js';

const SECRET_EXIF = 'DATO-PRIVADO-DEL-AUTOR';

/** JPEG de prueba con EXIF (autor, copyright) que NO debe sobrevivir al procesado. */
function jpegWithExif(width = 1200, height = 800): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: 40, g: 120, b: 200 } },
  })
    .jpeg()
    .withExif({ IFD0: { Artist: SECRET_EXIF, Copyright: SECRET_EXIF } })
    .toBuffer();
}

function png(width = 600, height = 600): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 4, background: { r: 255, g: 200, b: 0, alpha: 1 } },
  })
    .png()
    .toBuffer();
}

interface UploadOptions {
  file?: Buffer;
  filename?: string;
  title?: string;
  isPaid?: boolean;
  priceCents?: number;
}

async function upload(agent: Agent, csrfToken: string, options: UploadOptions = {}) {
  const req = agent
    .post('/api/creator/images')
    .set('X-CSRF-Token', csrfToken)
    .field('title', options.title ?? 'Atardecer')
    .field('isPaid', String(options.isPaid ?? false));
  if (options.priceCents !== undefined) void req.field('priceCents', String(options.priceCents));
  return req.attach('file', options.file ?? (await jpegWithExif()), options.filename ?? 'foto.jpg');
}

/** Descarga una URL firmada del driver local a través de la app. */
async function download(app: ReturnType<typeof createTestApp>['app'], url: string) {
  return request(app)
    .get(url)
    .buffer(true)
    .parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => {
        done(null, Buffer.concat(chunks));
      });
    });
}

function storedFiles(): string[] {
  return readdirSync(storageDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(storageDir, path.join(entry.parentPath, entry.name)));
}

describe('subida de imágenes', () => {
  it('exige sesión y perfil de creador', async () => {
    const { app, mailer } = createTestApp();
    const visitor = await createAgent(app);
    const user = await verifiedUser(app, mailer);

    expect((await upload(visitor.agent, visitor.csrfToken)).status).toBe(401);
    const asUser = await upload(user.agent, user.csrfToken);
    expect(asUser.status).toBe(403);
    expect(asUser.body.error.code).toBe('NOT_A_CREATOR');
  });

  it('guarda el original SIN metadatos EXIF y genera miniatura y vista previa WebP', async () => {
    const { app, mailer, storage } = createTestApp();
    const creator = await verifiedCreator(app, mailer);

    const res = await upload(creator.agent, creator.csrfToken, { title: '  Mi foto  ' });

    expect(res.status).toBe(201);
    expect(res.body.image).toMatchObject({
      title: 'Mi foto',
      width: 1200,
      height: 800,
      isPaid: false,
      priceCents: null,
      status: 'PUBLISHED',
      access: 'owner',
    });
    const row = await prisma.image.findUniqueOrThrow({ where: { id: res.body.image.id } });
    expect(row.mimeType).toBe('image/jpeg');

    const original = await storage.get(row.originalKey);
    expect((await sharp(original).metadata()).exif).toBeUndefined();
    expect(original.includes(Buffer.from(SECRET_EXIF))).toBe(false);

    const preview = await sharp(await storage.get(row.previewKey ?? '')).metadata();
    const thumb = await sharp(await storage.get(row.thumbKey ?? '')).metadata();
    expect(preview.format).toBe('webp');
    expect(thumb.format).toBe('webp');
    expect(Math.max(thumb.width, thumb.height)).toBe(480);
  });

  it('rechaza archivos que no son JPG/PNG/WebP aunque tengan extensión de imagen', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const gif = await sharp({
      create: { width: 10, height: 10, channels: 3, background: '#000' },
    })
      .gif()
      .toBuffer();

    const fakeJpg = await upload(creator.agent, creator.csrfToken, {
      file: Buffer.from('<script>alert(1)</script>'),
      filename: 'foto.jpg',
    });
    const realGif = await upload(creator.agent, creator.csrfToken, {
      file: gif,
      filename: 'a.jpg',
    });

    expect(fakeJpg.status).toBe(400);
    expect(fakeJpg.body.error.code).toBe('INVALID_IMAGE');
    expect(realGif.status).toBe(400);
  });

  it('rechaza archivos más grandes que el máximo configurado', async () => {
    const { app, mailer } = createTestApp({
      config: {
        images: { ...createTestConfigImages(), maxUploadBytes: 10 * 1024 },
      },
    });
    const creator = await verifiedCreator(app, mailer);

    const res = await upload(creator.agent, creator.csrfToken, { file: await png(800, 800) });

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
  });

  it('rechaza imágenes con demasiados píxeles (bomba de descompresión)', async () => {
    const { app, mailer } = createTestApp({
      config: { images: { ...createTestConfigImages(), maxImagePixels: 100_000 } },
    });
    const creator = await verifiedCreator(app, mailer);

    const res = await upload(creator.agent, creator.csrfToken, { file: await png(1000, 1000) });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_IMAGE');
  });

  it('valida el precio: de pago sin evento necesita precio propio, en centavos enteros', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);

    const noPrice = await upload(creator.agent, creator.csrfToken, { isPaid: true });
    const tooHigh = await upload(creator.agent, creator.csrfToken, {
      isPaid: true,
      priceCents: 100_000_000_01,
    });
    const decimal = await creator.agent
      .post('/api/creator/images')
      .set('X-CSRF-Token', creator.csrfToken)
      .field('title', 'x')
      .field('isPaid', 'true')
      .field('priceCents', '10.5')
      .attach('file', await png(), 'a.png');
    const freeIgnoresPrice = await upload(creator.agent, creator.csrfToken, {
      isPaid: false,
      priceCents: 50,
    });

    expect(noPrice.status).toBe(400);
    expect(noPrice.body.error.code).toBe('PRICE_REQUIRED');
    expect(tooHigh.status).toBe(400);
    expect(decimal.status).toBe(400);
    expect(freeIgnoresPrice.status).toBe(201);
    expect(freeIgnoresPrice.body.image.priceCents).toBeNull();
  });

  it('la vista previa de una imagen de pago lleva marca de agua', async () => {
    const { app, mailer, storage } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const file = await png(960, 960);

    const free = await upload(creator.agent, creator.csrfToken, { file, isPaid: false });
    const paid = await upload(creator.agent, creator.csrfToken, {
      file,
      isPaid: true,
      priceCents: 10,
    });

    const keyOf = async (id: string) =>
      (await prisma.image.findUniqueOrThrow({ where: { id } })).previewKey ?? '';
    const pixels = async (id: string) =>
      sharp(await storage.get(await keyOf(id)))
        .resize(200, 200)
        .raw()
        .toBuffer();
    const [freePixels, paidPixels] = await Promise.all([
      pixels(free.body.image.id),
      pixels(paid.body.image.id),
    ]);
    let difference = 0;
    for (let i = 0; i < freePixels.length; i++) {
      difference += Math.abs((freePixels[i] ?? 0) - (paidPixels[i] ?? 0));
    }
    // Misma imagen de origen: si las vistas previas difieren, es por la marca de agua.
    expect(difference / freePixels.length).toBeGreaterThan(2);
  });
});

describe('galería pública', () => {
  it('lista solo publicadas, con vistas previas firmadas y NUNCA el original', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const free = await upload(creator.agent, creator.csrfToken, { title: 'Gratis' });
    const paid = await upload(creator.agent, creator.csrfToken, {
      title: 'De pago',
      isPaid: true,
      priceCents: 25,
    });
    const hidden = await upload(creator.agent, creator.csrfToken, { title: 'Oculta' });
    await creator.agent
      .patch(`/api/creator/images/${hidden.body.image.id as string}`)
      .set('X-CSRF-Token', creator.csrfToken)
      .send({ status: 'HIDDEN' });

    const res = await request(app).get(`/api/creators/${creator.handle}/images`);

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('no-store');
    const titles = res.body.items.map((i: { title: string }) => i.title);
    expect(titles).toEqual(['De pago', 'Gratis']);
    expect(res.body.items[0]).toMatchObject({ access: 'locked', priceCents: 25 });
    expect(res.body.items[1]).toMatchObject({ access: 'free' });

    const raw = JSON.stringify(res.body);
    const originalKeys = await prisma.image.findMany({
      where: { id: { in: [free.body.image.id, paid.body.image.id] } },
      select: { originalKey: true },
    });
    expect(raw).not.toContain('originals/');
    for (const { originalKey } of originalKeys) expect(raw).not.toContain(originalKey);
    expect(raw).not.toContain('originalKey');
  });

  it('pagina con cursor', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    for (const title of ['uno', 'dos', 'tres']) {
      await upload(creator.agent, creator.csrfToken, { title, file: await png(100, 100) });
    }

    const first = await request(app).get(`/api/creators/${creator.handle}/images?limit=2`);
    const second = await request(app).get(
      `/api/creators/${creator.handle}/images?limit=2&cursor=${first.body.nextCursor as string}`,
    );

    expect(first.body.items.map((i: { title: string }) => i.title)).toEqual(['tres', 'dos']);
    expect(second.body.items.map((i: { title: string }) => i.title)).toEqual(['uno']);
    expect(second.body.nextCursor).toBeNull();
  });

  it('muestra el perfil público y 404 para creadores inexistentes', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    await upload(creator.agent, creator.csrfToken);

    const profile = await request(app).get(`/api/creators/${creator.handle}`);
    const missing = await request(app).get('/api/creators/no-existe-este');

    expect(profile.body.creator).toMatchObject({ handle: creator.handle, imageCount: 1 });
    expect(missing.status).toBe(404);
  });

  it('las vistas previas firmadas se pueden descargar', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    await upload(creator.agent, creator.csrfToken);

    const list = await request(app).get(`/api/creators/${creator.handle}/images`);
    const thumb = await download(app, list.body.items[0].thumbUrl as string);

    expect(thumb.status).toBe(200);
    expect(thumb.headers['content-type']).toBe('image/webp');
    expect((await sharp(thumb.body as Buffer).metadata()).format).toBe('webp');
  });
});

describe('original (URL firmada)', () => {
  async function scenario() {
    const ctx = createTestApp();
    const creator = await verifiedCreator(ctx.app, ctx.mailer);
    const buyer = await verifiedUser(ctx.app, ctx.mailer);
    const stranger = await verifiedUser(ctx.app, ctx.mailer);
    const visitor = await createAgent(ctx.app);
    const free = await upload(creator.agent, creator.csrfToken);
    const paid = await upload(creator.agent, creator.csrfToken, { isPaid: true, priceCents: 30 });
    const paidId = paid.body.image.id as string;

    // Desbloqueo cargado directo en la base (el flujo de pago es la etapa 4).
    const buyerRow = await prisma.user.findUniqueOrThrow({ where: { email: buyer.email } });
    await prisma.unlock.create({
      data: { userId: buyerRow.id, imageId: paidId, priceCents: 30, currency: 'ARS' },
    });
    return {
      ...ctx,
      creator,
      buyer,
      stranger,
      visitor,
      freeId: free.body.image.id as string,
      paidId,
    };
  }

  it('gratis: cualquiera, incluso sin sesión, obtiene una URL que vence en 2 minutos', async () => {
    const { app, visitor, freeId } = await scenario();

    const res = await visitor.agent.get(`/api/images/${freeId}/original`);

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const ttl = (new Date(res.body.expiresAt as string).getTime() - Date.now()) / 1000;
    expect(ttl).toBeGreaterThan(100);
    expect(ttl).toBeLessThanOrEqual(120);
    const file = await download(app, res.body.url as string);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe('image/jpeg');
  });

  it('de pago: bloqueada para visitantes y usuarios que no pagaron', async () => {
    const { visitor, stranger, paidId } = await scenario();

    const asVisitor = await visitor.agent.get(`/api/images/${paidId}/original`);
    const asStranger = await stranger.agent.get(`/api/images/${paidId}/original`);

    expect(asVisitor.status).toBe(403);
    expect(asVisitor.body.error.code).toBe('IMAGE_LOCKED');
    expect(asVisitor.body.url).toBeUndefined();
    expect(asStranger.status).toBe(403);
  });

  it('de pago: disponible para su creador y para quien la desbloqueó', async () => {
    const { creator, buyer, paidId } = await scenario();

    const asCreator = await creator.agent.get(`/api/images/${paidId}/original`);
    const asBuyer = await buyer.agent.get(`/api/images/${paidId}/original`);
    const buyerView = await buyer.agent.get(`/api/images/${paidId}`);

    expect(asCreator.status).toBe(200);
    expect(asBuyer.status).toBe(200);
    expect(buyerView.body.image.access).toBe('unlocked');
  });

  it('oculta: invisible para el público, pero quien pagó no pierde el acceso', async () => {
    const { creator, buyer, stranger, paidId } = await scenario();
    await creator.agent
      .patch(`/api/creator/images/${paidId}`)
      .set('X-CSRF-Token', creator.csrfToken)
      .send({ status: 'HIDDEN' });

    expect((await stranger.agent.get(`/api/images/${paidId}`)).status).toBe(404);
    expect((await stranger.agent.get(`/api/images/${paidId}/original`)).status).toBe(404);
    expect((await buyer.agent.get(`/api/images/${paidId}/original`)).status).toBe(200);
  });

  it('retirada por moderación: nadie la obtiene, ni el creador', async () => {
    const { creator, buyer, paidId } = await scenario();
    await prisma.image.update({ where: { id: paidId }, data: { status: 'REMOVED' } });

    expect((await creator.agent.get(`/api/images/${paidId}/original`)).status).toBe(404);
    expect((await buyer.agent.get(`/api/images/${paidId}/original`)).status).toBe(404);
  });

  it('una URL firmada vencida o alterada no sirve', async () => {
    const { app, visitor, freeId } = await scenario();
    const { url } = (await visitor.agent.get(`/api/images/${freeId}/original`)).body as {
      url: string;
    };
    const parsed = new URL(url, 'http://localhost');

    const expired = new URL(parsed);
    expired.searchParams.set('exp', String(Math.floor(Date.now() / 1000) - 10));
    const otherFile = new URL(parsed);
    otherFile.pathname = parsed.pathname.replace('originals/', 'previews/');
    const traversal = `/api/local-storage/originals/..%2F..%2Fetc/passwd.jpg${parsed.search}`;

    expect((await request(app).get(expired.pathname + expired.search)).status).toBe(403);
    expect((await request(app).get(otherFile.pathname + otherFile.search)).status).toBe(403);
    expect((await request(app).get(traversal)).status).toBe(400);
  });

  it('tiene rate limit', async () => {
    const ctx = createTestApp({
      config: {
        rateLimits: generousLimits({ originalUrlPerUser: { windowMs: 60_000, limit: 2 } }),
      },
    });
    const creator = await verifiedCreator(ctx.app, ctx.mailer);
    const id = (await upload(creator.agent, creator.csrfToken)).body.image.id as string;

    const statuses: number[] = [];
    for (let i = 0; i < 3; i++) {
      statuses.push((await creator.agent.get(`/api/images/${id}/original`)).status);
    }

    expect(statuses).toEqual([200, 200, 429]);
  });
});

describe('edición y borrado', () => {
  it('pasar de gratis a pago regenera las vistas previas (con marca) y borra las viejas', async () => {
    const { app, mailer, storage } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const id = (await upload(creator.agent, creator.csrfToken)).body.image.id as string;
    const before = await prisma.image.findUniqueOrThrow({ where: { id } });

    const res = await creator.agent
      .patch(`/api/creator/images/${id}`)
      .set('X-CSRF-Token', creator.csrfToken)
      .send({ isPaid: true, priceCents: 40 });

    expect(res.status).toBe(200);
    expect(res.body.image).toMatchObject({ isPaid: true, priceCents: 40 });
    const after = await prisma.image.findUniqueOrThrow({ where: { id } });
    expect(after.previewKey).not.toBe(before.previewKey);
    expect(after.thumbKey).not.toBe(before.thumbKey);
    await expect(storage.get(before.previewKey ?? '')).rejects.toThrow();
    expect(after.originalKey).toBe(before.originalKey);
  });

  it('pasar a pago sin precio falla; pasar a gratis borra el precio', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const freeId = (await upload(creator.agent, creator.csrfToken)).body.image.id as string;
    const paidId = (await upload(creator.agent, creator.csrfToken, { isPaid: true, priceCents: 9 }))
      .body.image.id as string;

    const withoutPrice = await creator.agent
      .patch(`/api/creator/images/${freeId}`)
      .set('X-CSRF-Token', creator.csrfToken)
      .send({ isPaid: true });
    const toFree = await creator.agent
      .patch(`/api/creator/images/${paidId}`)
      .set('X-CSRF-Token', creator.csrfToken)
      .send({ isPaid: false });

    expect(withoutPrice.status).toBe(400);
    expect(withoutPrice.body.error.code).toBe('PRICE_REQUIRED');
    expect(toFree.body.image).toMatchObject({ isPaid: false, priceCents: null });
  });

  it('un creador no puede tocar imágenes de otro', async () => {
    const { app, mailer } = createTestApp();
    const owner = await verifiedCreator(app, mailer);
    const intruder = await verifiedCreator(app, mailer);
    const id = (await upload(owner.agent, owner.csrfToken)).body.image.id as string;

    const edit = await intruder.agent
      .patch(`/api/creator/images/${id}`)
      .set('X-CSRF-Token', intruder.csrfToken)
      .send({ title: 'robada' });
    const remove = await intruder.agent
      .delete(`/api/creator/images/${id}`)
      .set('X-CSRF-Token', intruder.csrfToken);

    expect(edit.status).toBe(404);
    expect(remove.status).toBe(404);
    expect((await prisma.image.findUniqueOrThrow({ where: { id } })).title).toBe('Atardecer');
  });

  it('borrar elimina la fila y los 3 archivos; si alguien la compró, no se puede borrar', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const buyer = await verifiedUser(app, mailer);
    const lonely = (await upload(creator.agent, creator.csrfToken)).body.image.id as string;
    const sold = (await upload(creator.agent, creator.csrfToken, { isPaid: true, priceCents: 5 }))
      .body.image.id as string;
    const keys = await prisma.image.findUniqueOrThrow({ where: { id: lonely } });
    const buyerRow = await prisma.user.findUniqueOrThrow({ where: { email: buyer.email } });
    await prisma.unlock.create({
      data: { userId: buyerRow.id, imageId: sold, priceCents: 5, currency: 'ARS' },
    });

    const deleted = await creator.agent
      .delete(`/api/creator/images/${lonely}`)
      .set('X-CSRF-Token', creator.csrfToken);
    const blocked = await creator.agent
      .delete(`/api/creator/images/${sold}`)
      .set('X-CSRF-Token', creator.csrfToken);

    expect(deleted.status).toBe(204);
    expect(await prisma.image.findUnique({ where: { id: lonely } })).toBeNull();
    const files = storedFiles();
    for (const key of [keys.originalKey, keys.previewKey, keys.thumbKey]) {
      expect(files).not.toContain(key);
    }
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('IMAGE_HAS_BUYERS');
  });

  it('el creador lista todas sus imágenes con estado y cantidad de desbloqueos', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    await upload(creator.agent, creator.csrfToken, { title: 'a' });

    const res = await creator.agent.get('/api/creator/images');

    expect(res.status).toBe(200);
    expect(res.body.items[0]).toMatchObject({ title: 'a', status: 'PUBLISHED', unlockCount: 0 });
  });
});

describe('perfil del creador', () => {
  it('edita nombre y bio, y sube un avatar', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);

    const edit = await creator.agent
      .patch('/api/creator/profile')
      .set('X-CSRF-Token', creator.csrfToken)
      .send({ displayName: 'Ana Fotógrafa', bio: 'Fotos de montaña' });
    const avatar = await creator.agent
      .post('/api/creator/profile/avatar')
      .set('X-CSRF-Token', creator.csrfToken)
      .attach('file', await jpegWithExif(), 'avatar.jpg');
    const profile = await request(app).get(`/api/creators/${creator.handle}`);

    expect(edit.status).toBe(204);
    expect(avatar.status).toBe(204);
    expect(profile.body.creator).toMatchObject({
      displayName: 'Ana Fotógrafa',
      bio: 'Fotos de montaña',
    });
    const avatarFile = await download(app, profile.body.creator.avatarUrl as string);
    const meta = await sharp(avatarFile.body as Buffer).metadata();
    expect([meta.width, meta.height, meta.exif]).toEqual([400, 400, undefined]);
  });
});

function createTestConfigImages() {
  return {
    maxUploadBytes: 2 * 1024 * 1024,
    maxImagePixels: 50_000_000,
    priceMinCoins: 1,
    priceMaxCoins: 1000,
    originalUrlTtlSeconds: 120,
    previewUrlTtlSeconds: 300,
    previewStyle: 'watermark' as const,
  };
}
