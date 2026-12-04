import {
  activateCreatorInputSchema,
  createImageFieldsSchema,
  type CreatorImageList,
  type CreatorStats,
  type MeResponse,
  updateCreatorProfileInputSchema,
  updateImageInputSchema,
} from '@app/shared';
import { type Request, Router } from 'express';
import { z } from 'zod';
import type { AppConfig } from '../../config/app-config.js';
import { HttpError } from '../../lib/http-error.js';
import { getAuth, requireCreator, requireVerifiedEmail } from '../../middlewares/auth-guards.js';
import type { RateLimiters } from '../../middlewares/rate-limit.js';
import { getUploadedFile, singleImageUpload } from '../../middlewares/upload.js';
import { toSessionUser } from '../auth/auth-context.js';
import type { ImagesService } from '../images/images.service.js';
import type { CreatorService } from './creator.service.js';

export interface CreatorRoutesDeps {
  creators: CreatorService;
  images: ImagesService;
  config: Pick<AppConfig, 'images' | 'creatorSignup'>;
  limits: RateLimiters;
}

/** Id del perfil de creador del usuario (requireCreator ya garantiza que existe). */
function creatorId(req: Request): string {
  const profile = getAuth(req).user.creatorProfile;
  if (!profile) throw new HttpError(403, 'NOT_A_CREATOR', 'Necesitás un perfil de creador activo');
  return profile.id;
}

const imageIdSchema = z.uuid();
function imageIdParam(req: Request): string {
  const parsed = imageIdSchema.safeParse(req.params.id);
  if (!parsed.success) throw new HttpError(404, 'NOT_FOUND', 'Imagen no encontrada');
  return parsed.data;
}

/** Rutas del panel del creador: /api/creator/... */
export function creatorRouter({ creators, images, config, limits }: CreatorRoutesDeps): Router {
  const router = Router();
  const upload = singleImageUpload(config.images.maxUploadBytes);
  const uploadLimit = limits.byUser('uploadPerUser');

  /** Un usuario con email confirmado activa su perfil de creador. */
  router.post('/activate', requireVerifiedEmail, async (req, res) => {
    const input = activateCreatorInputSchema.parse(req.body);
    const current = getAuth(req).user;
    if (config.creatorSignup === 'admin' && current.role !== 'ADMIN') {
      throw new HttpError(
        403,
        'CREATOR_SIGNUP_CLOSED',
        'Solo el fotógrafo del sitio puede subir fotos',
      );
    }
    const user = await creators.activate(current, input);
    const body: MeResponse = { user: toSessionUser(user) };
    res.status(201).json(body);
  });

  // Todo lo que sigue exige un perfil de creador activo.
  router.use(requireCreator);

  router.get('/images', async (req, res) => {
    const body: CreatorImageList = { items: await images.listOwn(creatorId(req)) };
    res.set('Cache-Control', 'no-store').json(body);
  });

  // Orden importante: primero sesión/rol y rate limit; recién después se lee el archivo.
  /** Resumen de ventas y ganancias (solo lectura). */
  router.get('/stats', async (req, res) => {
    const stats: CreatorStats = await creators.stats(creatorId(req));
    res.set('Cache-Control', 'no-store').json({ stats });
  });

  router.post('/images', uploadLimit, upload, async (req, res) => {
    const file = getUploadedFile(req);
    const fields = createImageFieldsSchema.parse(req.body);
    const image = await images.create(creatorId(req), file, fields);
    res.status(201).json({ image });
  });

  router.patch('/images/:id', async (req, res) => {
    const input = updateImageInputSchema.parse(req.body);
    const image = await images.update(creatorId(req), imageIdParam(req), input);
    res.json({ image });
  });

  router.delete('/images/:id', async (req, res) => {
    await images.remove(creatorId(req), imageIdParam(req));
    res.status(204).end();
  });

  router.patch('/profile', async (req, res) => {
    await creators.updateProfile(creatorId(req), updateCreatorProfileInputSchema.parse(req.body));
    res.status(204).end();
  });

  for (const kind of ['avatar', 'cover'] as const) {
    router.post(`/profile/${kind}`, uploadLimit, upload, async (req, res) => {
      await creators.setProfileImage(creatorId(req), kind, getUploadedFile(req));
      res.status(204).end();
    });
  }

  return router;
}
