import { creatorHandleSchema, imageListQuerySchema, type ImagePage } from '@app/shared';
import { type Request, Router } from 'express';
import { z } from 'zod';
import type { AppConfig } from '../../config/app-config.js';
import { HttpError } from '../../lib/http-error.js';
import { limitByUser } from '../../middlewares/rate-limit.js';
import type { CreatorService } from '../creators/creator.service.js';
import type { ImagesService } from './images.service.js';

export interface PublicRoutesDeps {
  creators: CreatorService;
  images: ImagesService;
  config: Pick<AppConfig, 'rateLimits'>;
}

function handleParam(req: Request): string {
  const parsed = creatorHandleSchema.safeParse(req.params.handle);
  if (!parsed.success) throw new HttpError(404, 'NOT_FOUND', 'Creador no encontrado');
  return parsed.data;
}

function imageIdParam(req: Request): string {
  const parsed = z.uuid().safeParse(req.params.id);
  if (!parsed.success) throw new HttpError(404, 'NOT_FOUND', 'Imagen no encontrada');
  return parsed.data;
}

/** Perfiles y galerías públicas. Solo devuelven vistas previas, nunca originales. */
export function publicCreatorsRouter({ creators, images }: PublicRoutesDeps): Router {
  const router = Router();

  router.get('/:handle', async (req, res) => {
    res.json({ creator: await creators.getPublic(handleParam(req)) });
  });

  router.get('/:handle/images', async (req, res) => {
    const handle = handleParam(req);
    await creators.getPublic(handle); // 404 si el creador no existe o está inactivo
    const body: ImagePage = await images.listByCreator(
      handle,
      imageListQuerySchema.parse(req.query),
      req.auth?.user,
    );
    // Las URLs firmadas vencen: que nadie (proxy o navegador) guarde esta respuesta.
    res.set('Cache-Control', 'private, no-store').json(body);
  });

  return router;
}

export function publicImagesRouter({ images, config }: PublicRoutesDeps): Router {
  const router = Router();

  router.get('/:id', async (req, res) => {
    const image = await images.getPublic(imageIdParam(req), req.auth?.user);
    res.set('Cache-Control', 'private, no-store').json({ image });
  });

  /** URL firmada del original (2-5 min). Único camino al original, con rate limit. */
  router.get(
    '/:id/original',
    limitByUser(config.rateLimits.originalUrlPerUser),
    async (req, res) => {
      const body = await images.getOriginalUrl(imageIdParam(req), req.auth?.user);
      res.set('Cache-Control', 'no-store').json(body);
    },
  );

  return router;
}
