import type { HealthResponse } from '@app/shared';
import { Router } from 'express';

export interface HealthDeps {
  checkDatabase: () => Promise<boolean>;
}

export function healthRouter({ checkDatabase }: HealthDeps): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    const databaseUp = await checkDatabase();
    const body: HealthResponse = {
      status: databaseUp ? 'ok' : 'degraded',
      database: databaseUp ? 'up' : 'down',
      timestamp: new Date().toISOString(),
    };
    res.status(databaseUp ? 200 : 503).json(body);
  });

  return router;
}
