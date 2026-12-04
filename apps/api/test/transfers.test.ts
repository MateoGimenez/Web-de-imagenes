import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  balanceOf,
  createPackage,
  expectLedgerConsistent,
  startPurchase,
} from './coins-helpers.js';
import { createTestApp, prisma, verifiedUser } from './helpers.js';

const TRANSFER = {
  alias: 'foto.partido.mp',
  cbu: null,
  holder: 'Juan Pérez',
  bank: 'Banco Ejemplo',
  cuit: null,
};

function transferApp(creatorSignup: 'admin' | 'open' = 'open') {
  return createTestApp({
    config: {
      payments: { provider: 'transfer', webhookBaseUrl: 'x', webhookToleranceSeconds: 300 },
      site: { whatsappNumber: '5491122334455', transfer: TRANSFER },
      creatorSignup,
    },
  });
}

async function setup() {
  const ctx = transferApp();
  const buyer = await verifiedUser(ctx.app, ctx.mailer);
  const admin = await verifiedUser(ctx.app, ctx.mailer);
  await prisma.user.update({ where: { email: admin.email }, data: { role: 'ADMIN' } });
  return { ...ctx, buyer, admin };
}

describe('pago por transferencia', () => {
  it('/api/site publica WhatsApp y datos de transferencia', async () => {
    const { app } = transferApp();
    const res = await request(app).get('/api/site');
    expect(res.status).toBe(200);
    expect(res.body.whatsappNumber).toBe('5491122334455');
    expect(res.body.transfer).toEqual(TRANSFER);
  });

  it('la compra queda pendiente con la página de datos; el admin la aprueba y acredita', async () => {
    const { buyer, admin } = await setup();
    const pack = await createPackage(500, 500_00);

    const res = await buyer.agent
      .post('/api/wallet/purchases')
      .set('X-CSRF-Token', buyer.csrfToken)
      .send({ packageId: pack.id });
    expect(res.status).toBe(201);
    const purchaseId = res.body.purchase.id as string;
    expect(res.body.checkoutUrl).toBe(`http://localhost:5173/pagos/transferencia/${purchaseId}`);
    expect(res.body.purchase.status).toBe('PENDING');
    expect(await balanceOf(buyer)).toBe(0);

    const approve = await admin.agent
      .post(`/api/admin/purchases/${purchaseId}/approve`)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(approve.status).toBe(200);
    expect(approve.body.purchase.status).toBe('PAID');
    expect(await balanceOf(buyer)).toBe(500);

    // Aprobar dos veces no acredita dos veces.
    const again = await admin.agent
      .post(`/api/admin/purchases/${purchaseId}/approve`)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(again.status).toBe(200);
    expect(await balanceOf(buyer)).toBe(500);
    await expectLedgerConsistent(buyer.email);

    const actions = await prisma.adminAction.findMany({ where: { targetId: purchaseId } });
    expect(actions.map((a) => a.action)).toEqual(['purchase.approve']);
  });

  it('el admin rechaza una transferencia que no llegó; después no se puede rechazar de nuevo', async () => {
    const { buyer, admin } = await setup();
    const pack = await createPackage(100);
    const { purchase } = await startPurchase(buyer, pack.id);

    const reject = await admin.agent
      .post(`/api/admin/purchases/${purchase.id}/reject`)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(reject.status).toBe(200);
    expect(reject.body.purchase.status).toBe('FAILED');

    const again = await admin.agent
      .post(`/api/admin/purchases/${purchase.id}/reject`)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(again.status).toBe(409);

    // Si la plata llega tarde, igual se puede aprobar.
    const late = await admin.agent
      .post(`/api/admin/purchases/${purchase.id}/approve`)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(late.status).toBe(200);
    expect(await balanceOf(buyer)).toBe(100);
  });

  it('un usuario común no puede aprobar', async () => {
    const { buyer } = await setup();
    const pack = await createPackage(100);
    const { purchase } = await startPurchase(buyer, pack.id);
    const res = await buyer.agent
      .post(`/api/admin/purchases/${purchase.id}/approve`)
      .set('X-CSRF-Token', buyer.csrfToken);
    expect(res.status).toBe(403);
    expect(await balanceOf(buyer)).toBe(0);
  });

  it('con otra pasarela, aprobar a mano no existe', async () => {
    const { app, mailer } = createTestApp();
    const admin = await verifiedUser(app, mailer);
    await prisma.user.update({ where: { email: admin.email }, data: { role: 'ADMIN' } });
    const res = await admin.agent
      .post(`/api/admin/purchases/${randomUUID()}/approve`)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(res.status).toBe(404);
  });

  it('un admin sí puede activar el perfil de fotógrafo con CREATOR_SIGNUP=admin', async () => {
    const { app, mailer } = transferApp('admin');
    const admin = await verifiedUser(app, mailer);
    await prisma.user.update({ where: { email: admin.email }, data: { role: 'ADMIN' } });
    const res = await admin.agent
      .post('/api/creator/activate')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        handle: `f${randomUUID().replaceAll('-', '').slice(0, 12)}`,
        displayName: 'El fotógrafo',
      });
    expect(res.status).toBe(201);
  });
});
