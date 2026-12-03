import {
  type CoinPackage,
  createPurchaseInputSchema,
  simulatePaymentInputSchema,
  transactionListQuerySchema,
  type WalletResponse,
} from '@app/shared';
import { type Request, Router } from 'express';
import { z } from 'zod';
import type { AppConfig } from '../../config/app-config.js';
import { HttpError } from '../../lib/http-error.js';
import { getAuth, requireAuth, requireVerifiedEmail } from '../../middlewares/auth-guards.js';
import { limitByUser } from '../../middlewares/rate-limit.js';
import type { PaymentsService } from '../payments/payments.service.js';
import type { WalletService } from './wallet.service.js';

export interface WalletRoutesDeps {
  wallet: WalletService;
  payments: PaymentsService;
  config: Pick<AppConfig, 'rateLimits'>;
}

function purchaseIdParam(req: Request): string {
  const parsed = z.uuid().safeParse(req.params.id);
  if (!parsed.success) throw new HttpError(404, 'NOT_FOUND', 'Compra no encontrada');
  return parsed.data;
}

/** Billetera del usuario logueado: /api/wallet/... */
export function walletRouter({ wallet, payments, config }: WalletRoutesDeps): Router {
  const router = Router();
  router.use(requireAuth);
  // Saldo y movimientos cambian con cada compra: nada de caché.
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/', async (req, res) => {
    const body: WalletResponse = { wallet: await wallet.get(getAuth(req).user.id) };
    res.json(body);
  });

  router.get('/transactions', async (req, res) => {
    const query = transactionListQuerySchema.parse(req.query);
    res.json(await wallet.listTransactions(getAuth(req).user.id, query));
  });

  router.post(
    '/purchases',
    requireVerifiedEmail,
    limitByUser(config.rateLimits.purchasePerUser),
    async (req, res) => {
      const { packageId } = createPurchaseInputSchema.parse(req.body);
      res.status(201).json(await payments.createPurchase(getAuth(req).user, packageId));
    },
  );

  router.get('/purchases/:id', async (req, res) => {
    const purchase = await payments.getPurchase(getAuth(req).user.id, purchaseIdParam(req));
    res.json({ purchase });
  });

  // Solo existe con la pasarela de prueba (que a su vez está prohibida en producción).
  if (payments.supportsSimulation) {
    router.post('/purchases/:id/simulate', requireVerifiedEmail, async (req, res) => {
      const input = simulatePaymentInputSchema.parse(req.body);
      const purchase = await payments.simulatePayment(
        getAuth(req).user,
        purchaseIdParam(req),
        input,
      );
      res.json({ purchase });
    });
  }

  return router;
}

/** Paquetes de coins a la venta (público): /api/coin-packages */
export function coinPackagesRouter(payments: PaymentsService): Router {
  const router = Router();
  router.get('/', async (_req, res) => {
    const items: CoinPackage[] = await payments.listPackages();
    res.json({ items });
  });
  return router;
}
