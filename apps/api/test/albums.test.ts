import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestApp, verifiedCreator, verifiedUser } from './helpers.js';

type Creator = Awaited<ReturnType<typeof verifiedCreator>>;

async function createAlbum(creator: Creator, body: Record<string, unknown>) {
  return creator.agent
    .post('/api/creator/albums')
    .set('X-CSRF-Token', creator.csrfToken)
    .send(body);
}

async function uploadTo(creator: Creator, albumId: string | null, priceCents?: number) {
  const file = await sharp({
    create: { width: 320, height: 240, channels: 3, background: { r: 200, g: 30, b: 90 } },
  })
    .jpeg()
    .toBuffer();
  const req = creator.agent
    .post('/api/creator/images')
    .set('X-CSRF-Token', creator.csrfToken)
    .field('title', 'Foto del evento')
    .field('isPaid', String(priceCents !== undefined));
  if (albumId) void req.field('albumId', albumId);
  if (priceCents !== undefined) void req.field('priceCents', String(priceCents));
  return req.attach('file', file, 'foto.jpg');
}

/** Slug único por test (los álbumes de todos los archivos comparten la tabla). */
const uniqueTitle = () => `Final ${randomUUID().slice(0, 8)}`;

describe('álbumes', () => {
  it('el fotógrafo crea un álbum, sube fotos a él y se ve en público', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const title = uniqueTitle();

    const created = await createAlbum(creator, { title, eventDate: '2026-11-21' });
    expect(created.status).toBe(201);
    const album = created.body.album as { id: string; slug: string; imageCount: number };
    expect(album.slug).toMatch(/^final-[a-z0-9]+$/);
    expect(album.imageCount).toBe(0);

    const upload = await uploadTo(creator, album.id, 30);
    expect(upload.status).toBe(201);
    expect(upload.body.image.albumId).toBe(album.id);
    await uploadTo(creator, null); // una sin álbum

    const list = await request(app).get('/api/albums');
    const listed = (list.body.items as { id: string; imageCount: number; coverUrl: string }[]).find(
      (a) => a.id === album.id,
    );
    expect(listed?.imageCount).toBe(1);
    expect(listed?.coverUrl).toBeTruthy();

    const detail = await request(app).get(`/api/albums/${album.slug}`);
    expect(detail.status).toBe(200);
    expect(detail.body.album.eventDate).toBe('2026-11-21');

    const images = await request(app).get(`/api/albums/${album.slug}/images`);
    expect(images.status).toBe(200);
    expect(images.body.items).toHaveLength(1);
    expect(images.body.items[0].access).toBe('locked');
  });

  it('arma slugs libres a partir del nombre y rechaza uno explícito repetido', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const title = uniqueTitle();
    const first = await createAlbum(creator, { title });
    const second = await createAlbum(creator, { title });
    expect(second.status).toBe(201);
    expect(second.body.album.slug).toBe(`${first.body.album.slug as string}-2`);

    const clash = await createAlbum(creator, { title: 'Otro', slug: first.body.album.slug });
    expect(clash.status).toBe(409);
    expect(clash.body.error.code).toBe('SLUG_TAKEN');
  });

  it('un álbum oculto no se ve en público y sus fotos tampoco por el álbum', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const { body } = await createAlbum(creator, { title: uniqueTitle() });
    const album = body.album as { id: string; slug: string };

    const hide = await creator.agent
      .patch(`/api/creator/albums/${album.id}`)
      .set('X-CSRF-Token', creator.csrfToken)
      .send({ isVisible: false });
    expect(hide.status).toBe(200);

    expect((await request(app).get(`/api/albums/${album.slug}`)).status).toBe(404);
    expect((await request(app).get(`/api/albums/${album.slug}/images`)).status).toBe(404);
    const own = await creator.agent.get('/api/creator/albums');
    expect((own.body.items as { id: string }[]).some((a) => a.id === album.id)).toBe(true);
  });

  it('no se puede subir a un álbum ajeno ni elegir de portada una foto de otro álbum', async () => {
    const { app, mailer } = createTestApp();
    const owner = await verifiedCreator(app, mailer);
    const other = await verifiedCreator(app, mailer);
    const { body } = await createAlbum(owner, { title: uniqueTitle() });
    const album = body.album as { id: string };

    const foreign = await uploadTo(other, album.id);
    expect(foreign.status).toBe(400);
    expect(foreign.body.error.code).toBe('ALBUM_NOT_FOUND');

    const outside = await uploadTo(owner, null);
    const cover = await owner.agent
      .patch(`/api/creator/albums/${album.id}`)
      .set('X-CSRF-Token', owner.csrfToken)
      .send({ coverImageId: outside.body.image.id });
    expect(cover.status).toBe(400);
  });

  it('borrar un álbum deja sus fotos sin álbum', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const { body } = await createAlbum(creator, { title: uniqueTitle() });
    const album = body.album as { id: string };
    const upload = await uploadTo(creator, album.id);

    const removed = await creator.agent
      .delete(`/api/creator/albums/${album.id}`)
      .set('X-CSRF-Token', creator.csrfToken);
    expect(removed.status).toBe(204);
    const image = await request(app).get(`/api/images/${upload.body.image.id as string}`);
    expect(image.body.image.albumId).toBeNull();
  });

  it('un usuario sin perfil de fotógrafo no puede crear álbumes', async () => {
    const { app, mailer } = createTestApp();
    const user = await verifiedUser(app, mailer);
    const res = await user.agent
      .post('/api/creator/albums')
      .set('X-CSRF-Token', user.csrfToken)
      .send({ title: 'x' });
    expect(res.status).toBe(403);
  });
});

describe('un solo fotógrafo (CREATOR_SIGNUP=admin)', () => {
  it('solo un admin puede activar el perfil de fotógrafo', async () => {
    const { app, mailer } = createTestApp({ config: { creatorSignup: 'admin' } });
    const user = await verifiedUser(app, mailer);
    const res = await user.agent
      .post('/api/creator/activate')
      .set('X-CSRF-Token', user.csrfToken)
      .send({ handle: `c${randomUUID().slice(0, 8)}`, displayName: 'Intruso' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CREATOR_SIGNUP_CLOSED');
  });
});
