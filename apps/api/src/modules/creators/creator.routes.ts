import { activateCreatorInputSchema, type MeResponse } from '@app/shared';
import { Router } from 'express';
import { getAuth, requireVerifiedEmail } from '../../middlewares/auth-guards.js';
import { toSessionUser } from '../auth/auth-context.js';
import type { CreatorService } from './creator.service.js';

export function creatorRouter(creators: CreatorService): Router {
  const router = Router();

  /** Un usuario con email confirmado activa su perfil de creador. */
  router.post('/activate', requireVerifiedEmail, async (req, res) => {
    const input = activateCreatorInputSchema.parse(req.body);
    const user = await creators.activate(getAuth(req).user, input);
    const body: MeResponse = { user: toSessionUser(user) };
    res.status(201).json(body);
  });

  return router;
}
