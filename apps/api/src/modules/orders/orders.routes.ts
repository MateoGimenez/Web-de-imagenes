import {
  type CreateOrderResponse,
  createOrderInputSchema,
  orderListQuerySchema,
  simulatePaymentInputSchema,
} from '@app/shared';
import { type Request, Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../../lib/http-error.js';
import { getAuth, requireAuth, requireVerifiedEmail } from '../../middlewares/auth-guards.js';
import type { RateLimiters } from '../../middlewares/rate-limit.js';
import type { OrdersService } from './orders.service.js';

function orderIdParam(req: Request): string {
  const parsed = z.uuid().safeParse(req.params.id);
  if (!parsed.success) throw new HttpError(404, 'NOT_FOUND', 'Pedido no encontrado');
  return parsed.data;
}

/** /api/orders — el carrito que se paga y el historial de compras del usuario. */
export function ordersRouter({
  orders,
  limits,
}: {
  orders: OrdersService;
  limits: RateLimiters;
}): Router {
  const router = Router();
  router.use(requireAuth);
  // Los pedidos cambian con cada aviso de pago y traen URLs firmadas: nada de caché.
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });

  router.post('/', requireVerifiedEmail, limits.byUser('orderPerUser'), async (req, res) => {
    const { imageIds } = createOrderInputSchema.parse(req.body);
    const body: CreateOrderResponse = await orders.create(getAuth(req).user, imageIds);
    res.status(201).json(body);
  });

  router.get('/', async (req, res) => {
    res.json(await orders.list(getAuth(req).user, orderListQuerySchema.parse(req.query)));
  });

  router.get('/:id', async (req, res) => {
    res.json({ order: await orders.get(getAuth(req).user, orderIdParam(req)) });
  });

  // Solo existe con la pasarela de prueba (que a su vez está prohibida en producción).
  if (orders.supportsSimulation) {
    router.post('/:id/simulate', requireVerifiedEmail, async (req, res) => {
      const input = simulatePaymentInputSchema.parse(req.body);
      res.json({
        order: await orders.simulatePayment(getAuth(req).user, orderIdParam(req), input),
      });
    });
  }

  return router;
}
