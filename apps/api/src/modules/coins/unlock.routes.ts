import { type UnlockBatchResponse, type UnlockResponse, unlockBatchInputSchema } from '@app/shared';
import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../../lib/http-error.js';
import { getAuth, requireVerifiedEmail } from '../../middlewares/auth-guards.js';
import type { RateLimiters } from '../../middlewares/rate-limit.js';
import type { UnlockService } from './unlock.service.js';

export interface UnlockRoutesDeps {
  unlocks: UnlockService;
  limits: RateLimiters;
}

/**
 * POST /api/images/:id/unlock — desbloquea una imagen pagando con coins.
 * POST /api/images/unlock-batch — el carrito: varias fotos en un solo cobro.
 */
export function unlockRouter({ unlocks, limits }: UnlockRoutesDeps): Router {
  const router = Router();

  router.post(
    '/:id/unlock',
    requireVerifiedEmail,
    limits.byUser('unlockPerUser'),
    async (req, res) => {
      const imageId = z.uuid().safeParse(req.params.id);
      if (!imageId.success) throw new HttpError(404, 'NOT_FOUND', 'Imagen no encontrada');

      const { created, ...result } = await unlocks.unlock(getAuth(req).user, imageId.data);
      const body: UnlockResponse = result;
      // 201 = se cobró y se creó el desbloqueo; 200 = ya estaba desbloqueada (no se cobró).
      res
        .status(created ? 201 : 200)
        .set('Cache-Control', 'no-store')
        .json(body);
    },
  );

  router.post(
    '/unlock-batch',
    requireVerifiedEmail,
    limits.byUser('unlockPerUser'),
    async (req, res) => {
      const { imageIds } = unlockBatchInputSchema.parse(req.body);
      const body: UnlockBatchResponse = await unlocks.unlockMany(getAuth(req).user, imageIds);
      res
        .status(body.unlocked.length > 0 ? 201 : 200)
        .set('Cache-Control', 'no-store')
        .json(body);
    },
  );

  return router;
}
