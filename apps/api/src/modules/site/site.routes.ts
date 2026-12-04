import type { SiteInfo } from '@app/shared';
import { Router } from 'express';
import type { SiteConfig } from '../../config/app-config.js';
import type { PrismaClient } from '../../generated/prisma/client.js';

/**
 * /api/site — datos públicos del sitio: WhatsApp, datos de transferencia y quién es el
 * fotógrafo. El sitio es de un solo fotógrafo: el primer perfil activo (lo crea un admin).
 */
export function siteRouter({
  site,
  creatorSignup,
  prisma,
}: {
  site: SiteConfig;
  creatorSignup: 'admin' | 'open';
  prisma: PrismaClient;
}): Router {
  const router = Router();
  router.get('/', async (_req, res) => {
    const photographer = await prisma.creatorProfile.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
      select: { handle: true },
    });
    const body: SiteInfo = {
      ...site,
      photographerHandle: photographer?.handle ?? null,
      creatorSignupOpen: creatorSignup === 'open',
    };
    res.set('Cache-Control', 'public, max-age=60');
    res.json(body);
  });
  return router;
}
