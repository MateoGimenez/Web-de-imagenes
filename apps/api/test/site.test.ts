import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { testJpeg } from './orders-helpers.js';
import { createTestApp, prisma, verifiedCreator, verifiedUser } from './helpers.js';

/**
 * "Tu web": las fotos del sitio son de todo el sitio y solo este archivo las toca. Los descuentos
 * (también de todo el sitio) se prueban en orders.test.ts, que es el único que los cambia.
 */
const { app, mailer } = createTestApp();

type LoggedIn = Awaited<ReturnType<typeof verifiedUser>>;

const IMAGES = '/api/creator/site/images';

beforeEach(async () => {
  await prisma.siteImage.deleteMany();
});

async function adminUser(): Promise<LoggedIn> {
  const user = await verifiedUser(app, mailer);
  await prisma.user.update({ where: { email: user.email }, data: { role: 'ADMIN' } });
  return user;
}

async function uploadSite(
  user: LoggedIn,
  fields: Record<string, string>,
  file?: Buffer,
  filename = 'foto.jpg',
) {
  const req = user.agent.post(IMAGES).set('X-CSRF-Token', user.csrfToken);
  for (const [key, value] of Object.entries(fields)) void req.field(key, value);
  return req.attach('file', file ?? (await testJpeg()), filename);
}

function patchSite(user: LoggedIn, id: string, body: object) {
  return user.agent.patch(`${IMAGES}/${id}`).set('X-CSRF-Token', user.csrfToken).send(body);
}

function deleteSite(user: LoggedIn, id: string) {
  return user.agent.delete(`${IMAGES}/${id}`).set('X-CSRF-Token', user.csrfToken);
}

function download(url: string) {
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

interface SiteImageBody {
  id: string;
  slot: string;
  url: string;
  alt: string;
  label: string | null;
  sortOrder: number;
}

describe('permisos de "Tu web"', () => {
  it('solo el dueño (admin o el fotógrafo del sitio) cambia la web', async () => {
    // Sin sesión: el CSRF corta antes (403) y el GET pide sesión (401).
    expect((await request(app).get(IMAGES)).status).toBe(401);

    const user = await verifiedUser(app, mailer);
    expect((await user.agent.get(IMAGES)).status).toBe(403);
    expect((await uploadSite(user, { slot: 'coverage' })).status).toBe(403);

    // Un fotógrafo que no es el del sitio (el sitio es del perfil activo más viejo).
    await verifiedCreator(app, mailer);
    const other = await verifiedCreator(app, mailer);
    const denied = await uploadSite(other, { slot: 'coverage' });
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('NOT_SITE_OWNER');
    const settings = await other.agent
      .put('/api/creator/site/settings')
      .set('X-CSRF-Token', other.csrfToken)
      .send({ discountTiers: [] });
    expect(settings.status).toBe(403);

    const admin = await adminUser();
    expect((await admin.agent.get(IMAGES)).status).toBe(200);
    expect(await prisma.siteImage.count()).toBe(0);
  });

  it('el fotógrafo del sitio puede cambiarla', async () => {
    const owner = await verifiedCreator(app, mailer);
    // Lo hacemos el perfil más viejo: pasa a ser el fotógrafo del sitio.
    await prisma.creatorProfile.update({
      where: { handle: owner.handle },
      data: { createdAt: new Date('2000-01-01T00:00:00Z') },
    });
    expect((await request(app).get('/api/site')).body.photographerHandle).toBe(owner.handle);

    const res = await uploadSite(owner, { slot: 'auth', alt: 'Ingreso' });
    expect(res.status).toBe(201);
  });

  it('exige CSRF', async () => {
    const admin = await adminUser();
    const res = await admin.agent.post(IMAGES).attach('file', await testJpeg(), 'foto.jpg');
    expect(res.status).toBe(403);
  });
});

describe('fotos de la web', () => {
  it('sube una foto sin marca de agua, en WebP, y aparece en /api/site', async () => {
    const admin = await adminUser();
    const res = await uploadSite(admin, { slot: 'coverage', alt: 'Cancha de hockey' });
    expect(res.status).toBe(201);
    const image = res.body.image as SiteImageBody & { width: number; height: number };
    expect(image).toMatchObject({
      slot: 'coverage',
      alt: 'Cancha de hockey',
      label: null,
      sortOrder: 0,
      width: expect.any(Number),
      height: expect.any(Number),
    });

    const file = await download(image.url);
    expect(file.status).toBe(200);
    expect((await sharp(file.body as Buffer).metadata()).format).toBe('webp');

    const site = await request(app).get('/api/site');
    expect(site.status).toBe(200);
    expect((site.body.images as SiteImageBody[]).map((i) => i.id)).toEqual([image.id]);
  });

  it('respeta el límite de cada lugar (SLOT_FULL) y libera el lugar al borrar', async () => {
    const admin = await adminUser();
    const first = await uploadSite(admin, { slot: 'coverage' });
    expect(first.status).toBe(201);

    const second = await uploadSite(admin, { slot: 'coverage' });
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('SLOT_FULL');
    // Otro lugar no se ve afectado.
    expect((await uploadSite(admin, { slot: 'auth' })).status).toBe(201);

    expect((await deleteSite(admin, first.body.image.id as string)).status).toBe(204);
    expect((await uploadSite(admin, { slot: 'coverage' })).status).toBe(201);
    expect(await prisma.siteImage.count({ where: { slot: 'coverage' } })).toBe(1);
  });

  it('varias subidas a la vez no pasan el límite', async () => {
    const admin = await adminUser();
    const file = await testJpeg();
    const results = await Promise.all(
      Array.from({ length: 4 }, () => uploadSite(admin, { slot: 'auth' }, file)),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409]);
    expect(await prisma.siteImage.count({ where: { slot: 'auth' } })).toBe(1);
  });

  it('agrega al final, reordena y edita textos; /api/site las devuelve ordenadas', async () => {
    const admin = await adminUser();
    const ids: string[] = [];
    for (const label of ['Hockey', 'Rugby', 'Fútbol']) {
      const res = await uploadSite(admin, { slot: 'sport', label, alt: `Partido de ${label}` });
      expect(res.status).toBe(201);
      ids.push(res.body.image.id as string);
    }
    const [hockey = '', rugby = '', futbol = ''] = ids;
    const orders = (await prisma.siteImage.findMany({ where: { slot: 'sport' } })).map(
      (row) => row.sortOrder,
    );
    expect(orders.sort()).toEqual([0, 1, 2]);

    // El fútbol pasa primero.
    expect((await patchSite(admin, futbol, { sortOrder: 0 })).status).toBe(200);
    expect((await patchSite(admin, hockey, { sortOrder: 1 })).status).toBe(200);
    const edited = await patchSite(admin, rugby, { sortOrder: 2, label: 'Rugby femenino' });
    expect(edited.body.image).toMatchObject({ label: 'Rugby femenino', sortOrder: 2 });
    // Un rótulo vacío lo borra.
    expect((await patchSite(admin, hockey, { label: '' })).body.image.label).toBeNull();

    const list = (await admin.agent.get(IMAGES)).body.items as SiteImageBody[];
    expect(list.map((i) => i.id)).toEqual([futbol, hockey, rugby]);
    const site = (await request(app).get('/api/site')).body.images as SiteImageBody[];
    expect(site.map((i) => i.id)).toEqual([futbol, hockey, rugby]);
  });

  it('ordena por lugar: galería, cobertura, deportes e ingreso', async () => {
    const admin = await adminUser();
    for (const slot of ['auth', 'sport', 'coverage', 'wall']) {
      expect((await uploadSite(admin, { slot })).status).toBe(201);
    }
    const site = (await request(app).get('/api/site')).body.images as SiteImageBody[];
    expect(site.map((i) => i.slot)).toEqual(['wall', 'coverage', 'sport', 'auth']);
  });

  it('borrar quita la fila y el archivo', async () => {
    const admin = await adminUser();
    const res = await uploadSite(admin, { slot: 'wall' });
    const image = res.body.image as SiteImageBody;
    expect((await download(image.url)).status).toBe(200);

    expect((await deleteSite(admin, image.id)).status).toBe(204);
    expect(await prisma.siteImage.count()).toBe(0);
    expect((await download(image.url)).status).toBe(404);
    expect((await deleteSite(admin, image.id)).status).toBe(404);
  });

  it('valida lugar, campos y archivo', async () => {
    const admin = await adminUser();
    expect((await uploadSite(admin, { slot: 'portada' })).status).toBe(400);
    expect((await uploadSite(admin, {})).status).toBe(400);
    expect((await uploadSite(admin, { slot: 'wall', extra: 'x' })).status).toBe(400);
    expect((await uploadSite(admin, { slot: 'wall', alt: 'a'.repeat(201) })).status).toBe(400);
    const notImage = await uploadSite(
      admin,
      { slot: 'wall' },
      Buffer.from('esto no es una imagen'),
      'foto.jpg',
    );
    expect(notImage.status).toBe(400);
    expect(await prisma.siteImage.count()).toBe(0);

    const id = (await uploadSite(admin, { slot: 'wall' })).body.image.id as string;
    expect((await patchSite(admin, id, { sortOrder: -1 })).status).toBe(400);
    expect((await patchSite(admin, id, { slot: 'auth' })).status).toBe(400);
    expect((await patchSite(admin, randomUUID(), { alt: 'x' })).status).toBe(404);
    expect((await patchSite(admin, 'no-es-uuid', { alt: 'x' })).status).toBe(404);
  });
});
