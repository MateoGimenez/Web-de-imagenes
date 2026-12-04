import {
  adjustmentInputSchema,
  adminActionQuerySchema,
  adminImageQuerySchema,
  adminPurchaseQuerySchema,
  adminReportQuerySchema,
  adminUserQuerySchema,
  moderateImageInputSchema,
  packageInputSchema,
  resolveReportInputSchema,
  setCreatorActiveInputSchema,
  transactionListQuerySchema,
  updatePackageInputSchema,
} from '@app/shared';
import { type Request, Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../../lib/http-error.js';
import { getAuth, requireRole } from '../../middlewares/auth-guards.js';
import type { RateLimiters } from '../../middlewares/rate-limit.js';
import type { WalletService } from '../coins/wallet.service.js';
import type { PaymentsService } from '../payments/payments.service.js';
import type { AdjustmentService } from './adjustment.service.js';
import type { AdminService } from './admin.service.js';
import type { ModerationService } from './moderation.service.js';

export interface AdminRoutesDeps {
  admin: AdminService;
  moderation: ModerationService;
  adjustments: AdjustmentService;
  wallet: WalletService;
  payments: PaymentsService;
  limits: RateLimiters;
}

/** Id de la URL. Si no es un UUID válido, 404 (como si no existiera). */
function idParam(req: Request, name = 'id'): string {
  const parsed = z.uuid().safeParse(req.params[name]);
  if (!parsed.success) throw new HttpError(404, 'NOT_FOUND', 'No encontrado');
  return parsed.data;
}

/**
 * /api/admin/* — solo ADMIN (los admins se crean por script, nunca por la API).
 * Nada de esto se cachea: son datos privados que cambian todo el tiempo.
 */
export function adminRouter({
  admin,
  moderation,
  adjustments,
  wallet,
  payments,
  limits,
}: AdminRoutesDeps): Router {
  const router = Router();
  router.use(requireRole('ADMIN'));
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });

  router.get('/overview', async (_req, res) => {
    res.json({ overview: await admin.overview() });
  });

  // ---------------- Moderación ----------------

  router.get('/images', async (req, res) => {
    res.json(await moderation.listImages(adminImageQuerySchema.parse(req.query)));
  });

  router.post('/images/:id/moderation', async (req, res) => {
    const input = moderateImageInputSchema.parse(req.body);
    await moderation.moderateImage(getAuth(req).user, idParam(req), input);
    res.status(204).end();
  });

  router.get('/images/:id/original', limits.byUser('originalUrlPerUser'), async (req, res) => {
    res.json(await moderation.originalUrl(getAuth(req).user, idParam(req)));
  });

  router.get('/reports', async (req, res) => {
    res.json(await moderation.listReports(adminReportQuerySchema.parse(req.query)));
  });

  router.post('/reports/:id/resolution', async (req, res) => {
    const input = resolveReportInputSchema.parse(req.body);
    await moderation.resolveReport(getAuth(req).user, idParam(req), input);
    res.status(204).end();
  });

  router.post('/creators/:id/status', async (req, res) => {
    const input = setCreatorActiveInputSchema.parse(req.body);
    await moderation.setCreatorActive(getAuth(req).user, idParam(req), input);
    res.status(204).end();
  });

  // ---------------- Usuarios y coins ----------------

  router.get('/users', async (req, res) => {
    res.json({ items: await admin.searchUsers(adminUserQuerySchema.parse(req.query)) });
  });

  router.get('/users/:id', async (req, res) => {
    res.json({ user: await admin.getUser(idParam(req)) });
  });

  router.get('/users/:id/transactions', async (req, res) => {
    const userId = idParam(req);
    await admin.getUser(userId); // 404 si no existe
    res.json(await wallet.listTransactions(userId, transactionListQuerySchema.parse(req.query)));
  });

  router.post('/users/:id/adjustments', async (req, res) => {
    const input = adjustmentInputSchema.parse(req.body);
    const result = await adjustments.adjust(getAuth(req).user, idParam(req), input);
    res.status(result.alreadyApplied ? 200 : 201).json(result);
  });

  // ---------------- Compras y paquetes ----------------

  router.get('/purchases', async (req, res) => {
    res.json(await admin.listPurchases(adminPurchaseQuerySchema.parse(req.query)));
  });

  // Transferencias: el admin confirma (o rechaza) que la plata llegó a la cuenta.
  router.post('/purchases/:id/approve', async (req, res) => {
    res.json({ purchase: await payments.approveTransfer(getAuth(req).user, idParam(req)) });
  });

  router.post('/purchases/:id/reject', async (req, res) => {
    res.json({ purchase: await payments.rejectTransfer(getAuth(req).user, idParam(req)) });
  });

  router.get('/packages', async (_req, res) => {
    res.json({ items: await admin.listPackages() });
  });

  router.post('/packages', async (req, res) => {
    const input = packageInputSchema.parse(req.body);
    res.status(201).json({ package: await admin.createPackage(getAuth(req).user, input) });
  });

  router.patch('/packages/:id', async (req, res) => {
    const input = updatePackageInputSchema.parse(req.body);
    res.json({ package: await admin.updatePackage(getAuth(req).user, idParam(req), input) });
  });

  // ---------------- Registro ----------------

  router.get('/actions', async (req, res) => {
    res.json(await admin.listActions(adminActionQuerySchema.parse(req.query)));
  });

  return router;
}
