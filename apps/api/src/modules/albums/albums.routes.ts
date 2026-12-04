import {
  type AlbumList,
  albumSlugSchema,
  createAlbumInputSchema,
  type CreatorAlbumList,
  type ImagePage,
  imageListQuerySchema,
  updateAlbumInputSchema,
} from '@app/shared';
import { type Request, Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../../lib/http-error.js';
import { getAuth, requireCreator } from '../../middlewares/auth-guards.js';
import type { ImagesService } from '../images/images.service.js';
import type { AlbumsService } from './albums.service.js';

function slugParam(req: Request): string {
  const parsed = albumSlugSchema.safeParse(req.params.slug);
  if (!parsed.success) throw new HttpError(404, 'NOT_FOUND', 'Álbum no encontrado');
  return parsed.data;
}

function idParam(req: Request): string {
  const parsed = z.uuid().safeParse(req.params.id);
  if (!parsed.success) throw new HttpError(404, 'NOT_FOUND', 'Álbum no encontrado');
  return parsed.data;
}

/** /api/albums — eventos públicos y sus fotos (vistas previas, nunca originales). */
export function publicAlbumsRouter({
  albums,
  images,
}: {
  albums: AlbumsService;
  images: ImagesService;
}): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    const body: AlbumList = { items: await albums.listPublic() };
    // Las portadas son URLs firmadas que vencen: sin caché compartida.
    res.set('Cache-Control', 'private, no-store').json(body);
  });

  router.get('/:slug', async (req, res) => {
    res
      .set('Cache-Control', 'private, no-store')
      .json({ album: await albums.getPublic(slugParam(req)) });
  });

  router.get('/:slug/images', async (req, res) => {
    const albumId = await albums.visibleId(slugParam(req));
    const body: ImagePage = await images.listByAlbum(
      albumId,
      imageListQuerySchema.parse(req.query),
      req.auth?.user,
    );
    res.set('Cache-Control', 'private, no-store').json(body);
  });

  return router;
}

/** /api/creator/albums — el fotógrafo arma sus eventos. */
export function creatorAlbumsRouter({ albums }: { albums: AlbumsService }): Router {
  const router = Router();
  router.use(requireCreator);

  const creatorId = (req: Request) => {
    const profile = getAuth(req).user.creatorProfile;
    if (!profile)
      throw new HttpError(403, 'NOT_A_CREATOR', 'Necesitás un perfil de creador activo');
    return profile.id;
  };

  router.get('/', async (req, res) => {
    const body: CreatorAlbumList = { items: await albums.listOwn(creatorId(req)) };
    res.set('Cache-Control', 'private, no-store').json(body);
  });

  router.post('/', async (req, res) => {
    const input = createAlbumInputSchema.parse(req.body);
    res.status(201).json({ album: await albums.create(creatorId(req), input) });
  });

  router.patch('/:id', async (req, res) => {
    const input = updateAlbumInputSchema.parse(req.body);
    res.json({ album: await albums.update(creatorId(req), idParam(req), input) });
  });

  router.delete('/:id', async (req, res) => {
    await albums.remove(creatorId(req), idParam(req));
    res.status(204).end();
  });

  return router;
}
