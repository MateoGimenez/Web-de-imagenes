import type { UnlockResponse } from '@app/shared';
import { Router } from 'express';
import { z } from 'zod';
import type { AppConfig } from '../../config/app-config.js';
import { HttpError } from '../../lib/http-error.js';
import { getAuth, requireVerifiedEmail } from '../../middlewares/auth-guards.js';
import { limitByUser } from '../../middlewares/rate-limit.js';
import type { UnlockService } from './unlock.service.js';

export interface UnlockRoutesDeps {
  unlocks: UnlockService;
  config: Pick<AppConfig, 'rateLimits'>;
}

/** POST /api/images/:id/unlock — desbloquea una imagen pagando con coins. */
export function unlockRouter({ unlocks, config }: UnlockRoutesDeps): Router {
  const router = Router();

  router.post(
    '/:id/unlock',
    requireVerifiedEmail,
    limitByUser(config.rateLimits.unlockPerUser),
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

  return router;
}
