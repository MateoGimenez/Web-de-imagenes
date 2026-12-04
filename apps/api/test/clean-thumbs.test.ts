import { pino } from 'pino';
import sharp from 'sharp';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createImagesService } from '../src/modules/images/images.service.js';
import { createPreviewCdnService } from '../src/modules/images/preview-cdn.service.js';
import { regenerateAll } from '../src/modules/images/regenerate.js';
import {
  type Agent,
  createAgent,
  createTestApp,
  prisma,
  testConfig,
  verifiedCreator,
  verifiedUser,
} from './helpers.js';

type App = ReturnType<typeof createTestApp>['app'];

/** Foto de un solo color: la marca de agua es lo único que la "ensucia". */
const plainPhoto = () =>
  sharp({ create: { width: 900, height: 600, channels: 3, background: '#2a6' } })
    .jpeg()
    .toBuffer();

async function uploadPaid(agent: Agent, csrfToken: string, isPaid = true) {
  const req = agent
    .post('/api/creator/images')
    .set('X-CSRF-Token', csrfToken)
    .field('title', 'Gol')
    .field('isPaid', String(isPaid));
  if (isPaid) void req.field('priceCents', '1000');
  const res = await req.attach('file', await plainPhoto(), 'foto.jpg');
  expect(res.status).toBe(201);
  return res.body.image.id as string;
}

async function download(app: App, url: string): Promise<Buffer> {
  const res = await request(app)
    .get(url)
    .buffer(true)
    .parse((r, done) => {
      const chunks: Buffer[] = [];
      r.on('data', (c: Buffer) => chunks.push(c));
      r.on('end', () => {
        done(null, Buffer.concat(chunks));
      });
    });
  expect(res.status).toBe(200);
  return res.body as Buffer;
}

/** ¿Tiene marca de agua? En una foto lisa, la marca agrega variación entre píxeles. */
async function hasWatermark(app: App, url: string): Promise<boolean> {
  const { channels } = await sharp(await download(app, url)).stats();
  return channels.some((c) => c.stdev > 3);
}

async function galleryThumb(agent: Agent | ReturnType<typeof request>, handle: string) {
  const res = await (agent as Agent).get(`/api/creators/${handle}/images`);
  return (res.body as { items: { thumbUrl: string }[] }).items[0]?.thumbUrl ?? '';
}

async function grantUnlock(email: string, imageId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  await prisma.unlock.create({
    data: { userId: user.id, imageId, priceCents: 1000, currency: 'ARS' },
  });
}

describe('miniaturas limpias de fotos de pago', () => {
  it('el público ve la miniatura con marca; quien la desbloqueó y el creador, la limpia', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const buyer = await verifiedUser(app, mailer);
    const curious = await verifiedUser(app, mailer);
    const id = await uploadPaid(creator.agent, creator.csrfToken);
    await grantUnlock(buyer.email, id);
    const visitor = (await createAgent(app)).agent;

    const publicThumb = await galleryThumb(visitor, creator.handle);
    const curiousThumb = await galleryThumb(curious.agent, creator.handle);
    const buyerThumb = await galleryThumb(buyer.agent, creator.handle);
    const ownerThumb = (
      (await creator.agent.get('/api/creator/images')).body as { items: { thumbUrl: string }[] }
    ).items[0]?.thumbUrl;
    const myPhotosThumb = (
      (await buyer.agent.get('/api/unlocks')).body as { items: { image: { thumbUrl: string } }[] }
    ).items[0]?.image.thumbUrl;

    expect(publicThumb).not.toContain('cleanthumbs');
    expect(curiousThumb).not.toContain('cleanthumbs');
    expect(await hasWatermark(app, publicThumb)).toBe(true);
    for (const url of [buyerThumb, ownerThumb ?? '', myPhotosThumb ?? '']) {
      expect(url).toContain('cleanthumbs');
      expect(await hasWatermark(app, url)).toBe(false);
    }
  });

  it('las gratis no tienen miniatura aparte (la pública ya es limpia)', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const id = await uploadPaid(creator.agent, creator.csrfToken, false);
    const row = await prisma.image.findUniqueOrThrow({ where: { id } });
    expect(row.cleanThumbKey).toBeNull();
    expect(await hasWatermark(app, await galleryThumb(creator.agent, creator.handle))).toBe(false);
  });

  it('pasar a gratis borra la limpia; volver a pago la crea de nuevo; borrar la foto la elimina', async () => {
    const { app, mailer, storage } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const id = await uploadPaid(creator.agent, creator.csrfToken);
    const patch = (body: object) =>
      creator.agent
        .patch(`/api/creator/images/${id}`)
        .set('X-CSRF-Token', creator.csrfToken)
        .send(body);
    const first = (await prisma.image.findUniqueOrThrow({ where: { id } })).cleanThumbKey ?? '';

    expect((await patch({ isPaid: false })).status).toBe(200);
    expect((await prisma.image.findUniqueOrThrow({ where: { id } })).cleanThumbKey).toBeNull();
    await expect(storage.get(first)).rejects.toThrow();

    expect((await patch({ isPaid: true, priceCents: 1500 })).status).toBe(200);
    const second = (await prisma.image.findUniqueOrThrow({ where: { id } })).cleanThumbKey ?? '';
    expect(second).toMatch(/^cleanthumbs\//);
    await expect(storage.get(second)).resolves.toBeInstanceOf(Buffer);

    await creator.agent.delete(`/api/creator/images/${id}`).set('X-CSRF-Token', creator.csrfToken);
    await expect(storage.get(second)).rejects.toThrow();
  });

  it('la base rechaza una miniatura limpia en una foto gratis', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const id = await uploadPaid(creator.agent, creator.csrfToken, false);
    await expect(
      prisma.image.update({ where: { id }, data: { cleanThumbKey: 'cleanthumbs/x/y.webp' } }),
    ).rejects.toThrow();
  });
});

describe('regenerar versiones (script images:regenerate)', () => {
  it('crea la miniatura limpia que les falta a las fotos viejas y renueva las versiones', async () => {
    const { app, mailer, storage } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const id = await uploadPaid(creator.agent, creator.csrfToken);
    // Una foto subida antes de esta etapa: sin miniatura limpia.
    const old = await prisma.image.update({ where: { id }, data: { cleanThumbKey: null } });
    const config = testConfig();
    const logger = pino({ level: 'silent' });
    const images = createImagesService({
      prisma,
      storage,
      logger,
      config: { ...config.images, previewStyle: 'blur' },
      previewCdn: createPreviewCdnService({ prisma, storage, logger }),
    });

    expect(await images.regenerateVersions(id)).toBe(true);

    const now = await prisma.image.findUniqueOrThrow({ where: { id } });
    expect(now.cleanThumbKey).toMatch(/^cleanthumbs\//);
    expect(now.previewKey).not.toBe(old.previewKey);
    expect(now.thumbKey).not.toBe(old.thumbKey);
    expect(now.originalKey).toBe(old.originalKey);
    await expect(storage.get(old.previewKey ?? '')).rejects.toThrow();
    expect(await images.regenerateVersions('01900000-0000-7000-8000-000000000000')).toBe(false);
  });
});

describe('regenerateAll', () => {
  it('con --solo-faltantes procesa solo las de pago sin miniatura limpia y sigue si una falla', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const paidOld = await uploadPaid(creator.agent, creator.csrfToken);
    const paidNew = await uploadPaid(creator.agent, creator.csrfToken);
    const free = await uploadPaid(creator.agent, creator.csrfToken, false);
    const broken = await uploadPaid(creator.agent, creator.csrfToken);
    await prisma.image.updateMany({
      where: { id: { in: [paidOld, broken] } },
      data: { cleanThumbKey: null },
    });
    const seen: string[] = [];
    const images = {
      regenerateVersions: (id: string) => {
        seen.push(id);
        if (id === broken) return Promise.reject(new Error('original perdido'));
        return Promise.resolve(true);
      },
    };

    const result = await regenerateAll(
      { prisma, images, logger: pino({ level: 'silent' }) },
      { onlyMissing: true, batchSize: 1 },
    );

    // Otras pruebas pueden dejar fotos sin miniatura: se mira solo este creador.
    expect(seen).toContain(paidOld);
    expect(seen).toContain(broken);
    expect(seen).not.toContain(paidNew);
    expect(seen).not.toContain(free);
    expect(result.failed).toBeGreaterThanOrEqual(1);
    expect(result.regenerated).toBe(seen.length - result.failed);
  });
});
