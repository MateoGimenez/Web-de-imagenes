import {
  createSiteImageFieldsSchema,
  type SiteImage,
  updateSiteImageInputSchema,
  updateSiteSettingsInputSchema,
} from '@app/shared';
import { type Request, type RequestHandler, Router } from 'express';
import { z } from 'zod';
import { forbidden, HttpError } from '../../lib/http-error.js';
import { getAuth, requireAuth } from '../../middlewares/auth-guards.js';
import type { RateLimiters } from '../../middlewares/rate-limit.js';
import { getUploadedFile, singleImageUpload } from '../../middlewares/upload.js';
import type { SiteService } from './site.service.js';

/**
 * /api/site — datos públicos del sitio: WhatsApp, quién es el fotógrafo, moneda, descuentos y
 * las fotos de la web. El sitio es de un solo fotógrafo: el primer perfil activo.
 */
export function siteRouter({ site }: { site: SiteService }): Router {
  const router = Router();
  router.get('/', async (_req, res) => {
    // Las URLs de las fotos vencen (firmadas): caché corta y solo del navegador.
    res.set('Cache-Control', 'private, max-age=60').json(await site.info());
  });
  return router;
}

function imageIdParam(req: Request): string {
  const parsed = z.uuid().safeParse(req.params.id);
  if (!parsed.success) throw new HttpError(404, 'NOT_FOUND', 'Foto no encontrada');
  return parsed.data;
}

/**
 * /api/creator/site — "Tu web" en el panel: fotos de la web y descuentos.
 * Solo el dueño: un ADMIN o el fotógrafo del sitio (aunque el registro de fotógrafos esté
 * abierto, otro fotógrafo no puede cambiar la web).
 */
export function creatorSiteRouter({
  site,
  maxUploadBytes,
  limits,
}: {
  site: SiteService;
  maxUploadBytes: number;
  limits: RateLimiters;
}): Router {
  const router = Router();

  const requireSiteOwner: RequestHandler = (req, _res, next) => {
    const { user } = getAuth(req);
    if (user.role === 'ADMIN') {
      next();
      return;
    }
    const profile = user.creatorProfile;
    if (!profile?.isActive) {
      next(forbidden('NOT_A_CREATOR', 'Necesitás un perfil de fotógrafo activo'));
      return;
    }
    site
      .photographer()
      .then((owner) => {
        next(
          owner?.id === profile.id
            ? undefined
            : forbidden('NOT_SITE_OWNER', 'Solo el dueño de la web puede cambiarla'),
        );
      })
      .catch(next);
  };

  router.use(requireAuth, requireSiteOwner);
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/images', async (_req, res) => {
    const body: { items: SiteImage[] } = { items: await site.listImages() };
    res.json(body);
  });

  // Primero rol y rate limit; recién después se lee el archivo.
  router.post(
    '/images',
    limits.byUser('uploadPerUser'),
    singleImageUpload(maxUploadBytes),
    async (req, res) => {
      const file = getUploadedFile(req);
      const fields = createSiteImageFieldsSchema.parse(req.body);
      res.status(201).json({ image: await site.createImage(file, fields) });
    },
  );

  router.patch('/images/:id', async (req, res) => {
    const input = updateSiteImageInputSchema.parse(req.body);
    res.json({ image: await site.updateImage(imageIdParam(req), input) });
  });

  router.delete('/images/:id', async (req, res) => {
    await site.removeImage(imageIdParam(req));
    res.status(204).end();
  });

  router.put('/settings', async (req, res) => {
    const { discountTiers } = updateSiteSettingsInputSchema.parse(req.body);
    res.json({ discountTiers: await site.updateDiscountTiers(discountTiers) });
  });

  return router;
}
