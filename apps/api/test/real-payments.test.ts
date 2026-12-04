import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { PaymentsConfig } from '../src/config/app-config.js';
import {
  mercadoPagoSignature,
  MP_REQUEST_ID_HEADER,
  MP_SIGNATURE_HEADER,
} from '../src/modules/payments/mercadopago-provider.js';
import { postOrder, startOrder, uploadImage } from './orders-helpers.js';
import { fakeGateway } from './fake-gateway.js';
import { createTestApp, prisma, verifiedCreator, verifiedUser } from './helpers.js';

type App = ReturnType<typeof createTestApp>['app'];
const common = { webhookBaseUrl: 'https://api.ejemplo.com', webhookToleranceSeconds: 300 };

const MP_SECRET = 'clave-secreta-integracion-mp';
const mpConfig: PaymentsConfig = {
  ...common,
  provider: 'mercadopago',
  accessToken: 'TEST-integracion',
  webhookSecret: MP_SECRET,
};

interface MpPayment {
  id: number;
  status: string;
  external_reference: string;
  transaction_amount: number;
  transaction_amount_refunded?: number;
  currency_id: string;
}

async function mpSetup() {
  const payments = new Map<string, MpPayment>();
  let apiDown = false;
  const gateway = fakeGateway((call) => {
    if (apiDown) return { status: 503, body: { message: 'unavailable' } };
    if (call.url.endsWith('/checkout/preferences')) {
      return {
        body: {
          id: 'pref-1',
          init_point: 'https://www.mercadopago.com.ar/checkout?pref_id=pref-1',
        },
      };
    }
    const id = call.url.split('/').at(-1) ?? '';
    const payment = payments.get(id);
    return payment ? { body: payment } : { status: 404, body: { message: 'not found' } };
  });
  const ctx = createTestApp({ config: { payments: mpConfig }, fetch: gateway.fetch });
  const creator = await verifiedCreator(ctx.app, ctx.mailer);
  const user = await verifiedUser(ctx.app, ctx.mailer);
  /** Pedido de una foto de `priceCents` (pendiente de pago en Mercado Pago). */
  const order = async (priceCents: number) =>
    (await startOrder(user, [await uploadImage(creator, priceCents)])).order;
  return {
    ...ctx,
    gateway,
    user,
    order,
    payments,
    setApiDown: (down: boolean) => {
      apiDown = down;
    },
  };
}

function mpNotify(app: App, paymentId: number) {
  const dataId = String(paymentId);
  const ts = String(Math.floor(Date.now() / 1000));
  const requestId = `req-${dataId}-${ts}`;
  const v1 = mercadoPagoSignature(MP_SECRET, { dataId, requestId, ts });
  return request(app)
    .post(`/api/webhooks/payments/mercadopago?data.id=${dataId}&type=payment`)
    .set('Content-Type', 'application/json')
    .set(MP_SIGNATURE_HEADER, `ts=${ts},v1=${v1}`)
    .set(MP_REQUEST_ID_HEADER, requestId)
    .send({ action: 'payment.updated', type: 'payment', data: { id: dataId } });
}

const owned = (email: string) => prisma.unlock.count({ where: { user: { email } } });

describe('Mercado Pago de punta a punta', () => {
  it('crea la preferencia y entrega las fotos cuando la API confirma el pago aprobado', async () => {
    const { app, gateway, user, payments, order } = await mpSetup();
    const pending = await order(150050);
    const preference = JSON.parse(gateway.calls.at(-1)?.body ?? '{}') as {
      notification_url: string;
      external_reference: string;
      back_urls: { success: string };
      items: { unit_price: number }[];
    };
    expect(preference.notification_url).toBe(
      'https://api.ejemplo.com/api/webhooks/payments/mercadopago',
    );
    expect(preference.external_reference).toBe(pending.id);
    expect(preference.items).toEqual([expect.objectContaining({ unit_price: 1500.5 })]);
    expect(preference.back_urls.success).toBe(
      `http://localhost:5173/pagos/resultado/${pending.id}`,
    );

    payments.set('555', {
      id: 555,
      status: 'approved',
      external_reference: pending.id,
      transaction_amount: 1500.5,
      currency_id: 'ARS',
    });
    expect((await mpNotify(app, 555)).body.outcome).toBe('paid');
    expect((await mpNotify(app, 555)).body.outcome).toBe('already_paid');
    expect(await owned(user.email)).toBe(1);
  });

  it('pago pendiente no entrega nada; cuando pasa a aprobado, sí', async () => {
    const { app, user, payments, order } = await mpSetup();
    const pending = await order(2000);
    const payment = {
      id: 600,
      status: 'in_process',
      external_reference: pending.id,
      transaction_amount: 20,
      currency_id: 'ARS',
    };
    payments.set('600', payment);
    expect((await mpNotify(app, 600)).body.outcome).toBe('ignored');
    payments.set('600', { ...payment, status: 'approved' });
    expect((await mpNotify(app, 600)).body.outcome).toBe('paid');
    expect(await owned(user.email)).toBe(1);
  });

  it('pago rechazado marca el pedido como fallido', async () => {
    const { app, payments, order } = await mpSetup();
    const pending = await order(2000);
    payments.set('650', {
      id: 650,
      status: 'rejected',
      external_reference: pending.id,
      transaction_amount: 20,
      currency_id: 'ARS',
    });
    expect((await mpNotify(app, 650)).body.outcome).toBe('marked_failed');
  });

  it('si la API de Mercado Pago no responde: 503 (reintenta después) y no entrega', async () => {
    const { app, user, payments, setApiDown, order } = await mpSetup();
    const pending = await order(3000);
    payments.set('700', {
      id: 700,
      status: 'approved',
      external_reference: pending.id,
      transaction_amount: 30,
      currency_id: 'ARS',
    });
    setApiDown(true);
    expect((await mpNotify(app, 700)).status).toBe(503);
    expect(await owned(user.email)).toBe(0);
    setApiDown(false);
    expect((await mpNotify(app, 700)).body.outcome).toBe('paid');
  });

  it('el monto que informa la API tiene que coincidir con el pedido', async () => {
    const { app, user, payments, order } = await mpSetup();
    const pending = await order(5000);
    payments.set('800', {
      id: 800,
      status: 'approved',
      external_reference: pending.id,
      transaction_amount: 1,
      currency_id: 'ARS',
    });
    expect((await mpNotify(app, 800)).body.outcome).toBe('amount_mismatch');
    expect(await owned(user.email)).toBe(0);
  });

  it('una devolución o un contracargo en Mercado Pago quitan las fotos', async () => {
    const { app, user, payments, order } = await mpSetup();
    const pending = await order(4000);
    const payment = {
      id: 900,
      status: 'approved',
      external_reference: pending.id,
      transaction_amount: 40,
      currency_id: 'ARS',
    };
    payments.set('900', payment);
    await mpNotify(app, 900);
    expect(await owned(user.email)).toBe(1);
    payments.set('900', { ...payment, status: 'charged_back' });
    expect((await mpNotify(app, 900)).body.outcome).toBe('reversed');
    expect(await owned(user.email)).toBe(0);
    payments.set('900', { ...payment, status: 'refunded' });
    expect((await mpNotify(app, 900)).body.outcome).toBe('already_reversed');
  });

  it('una devolución parcial se anota; si llega antes de pagar, paga igual', async () => {
    const { app, user, payments, order } = await mpSetup();
    const pending = await order(4000);
    // El primer aviso se perdió: cuando llega uno, el pago ya tiene una devolución parcial.
    payments.set('901', {
      id: 901,
      status: 'approved',
      external_reference: pending.id,
      transaction_amount: 40,
      transaction_amount_refunded: 12.5,
      currency_id: 'ARS',
    });
    expect((await mpNotify(app, 901)).body.outcome).toBe('partial_refund_recorded');
    expect((await mpNotify(app, 901)).body.outcome).toBe('already_paid');
    expect(await owned(user.email)).toBe(1);
    const row = await prisma.order.findUniqueOrThrow({ where: { id: pending.id } });
    expect(row).toMatchObject({ status: 'PAID', refundedCents: 1250 });
  });

  it('si Mercado Pago falla al crear el cobro: 502 y el pedido queda FAILED', async () => {
    const { app, mailer, user, setApiDown } = await mpSetup();
    const creator = await verifiedCreator(app, mailer);
    const id = await uploadImage(creator, 5000);
    setApiDown(true);
    const res = await postOrder(user, [id]);
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('PAYMENT_PROVIDER_ERROR');
    const last = await prisma.order.findFirstOrThrow({
      where: { user: { email: user.email } },
      orderBy: { createdAt: 'desc' },
    });
    expect(last.status).toBe('FAILED');
  });

  it('con Mercado Pago no existen la simulación ni el webhook de prueba', async () => {
    const { app, user, order } = await mpSetup();
    const pending = await order(5000);
    const simulate = await user.agent
      .post(`/api/orders/${pending.id}/simulate`)
      .set('X-CSRF-Token', user.csrfToken)
      .send({ outcome: 'approved' });
    expect(simulate.status).toBe(404);
    expect((await request(app).post('/api/webhooks/payments/mock').send({})).status).toBe(404);
  });

  it('un aviso mal firmado responde 400 y no entrega nada', async () => {
    const { app, user, payments, order } = await mpSetup();
    const pending = await order(5000);
    payments.set('950', {
      id: 950,
      status: 'approved',
      external_reference: pending.id,
      transaction_amount: 50,
      currency_id: 'ARS',
    });
    const res = await request(app)
      .post('/api/webhooks/payments/mercadopago?data.id=950&type=payment')
      .set(MP_SIGNATURE_HEADER, 'ts=1,v1=falsa')
      .send({ type: 'payment', data: { id: '950' } });
    expect(res.status).toBe(400);
    expect(await owned(user.email)).toBe(0);
  });
});
