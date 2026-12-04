import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fakeGateway } from '../../../test/fake-gateway.js';
import {
  createMercadoPagoProvider,
  mapMercadoPagoPayment,
  mercadoPagoSignature,
  MP_REQUEST_ID_HEADER,
  MP_SIGNATURE_HEADER,
  toCents,
} from './mercadopago-provider.js';
import { InvalidWebhookError, PaymentProviderError } from './payment-provider.js';

const SECRET = 'clave-secreta-de-mercadopago';
const orderId = randomUUID();
const approvedPayment = {
  id: 123456789,
  status: 'approved',
  external_reference: orderId,
  transaction_amount: 1500.5,
  currency_id: 'ARS',
};

function provider(payment: unknown = approvedPayment, status = 200) {
  const gateway = fakeGateway(() => ({ status, body: payment }));
  return {
    gateway,
    mp: createMercadoPagoProvider({
      accessToken: 'TEST-123',
      webhookSecret: SECRET,
      notificationUrl: 'https://api.ejemplo.com/api/webhooks/payments/mercadopago',
      fetch: gateway.fetch,
    }),
  };
}

function notification(dataId = '123456789', options: { secret?: string } = {}) {
  const requestId = 'req-abc';
  const ts = '1704908010';
  const v1 = mercadoPagoSignature(options.secret ?? SECRET, { dataId, requestId, ts });
  return {
    rawBody: Buffer.from(
      JSON.stringify({ type: 'payment', action: 'payment.updated', data: { id: dataId } }),
    ),
    query: { 'data.id': dataId, type: 'payment' },
    headers: { [MP_SIGNATURE_HEADER]: `ts=${ts},v1=${v1}`, [MP_REQUEST_ID_HEADER]: requestId },
  };
}

describe('Mercado Pago: webhook', () => {
  it('verifica la firma, consulta el pago a la API y lo traduce', async () => {
    const { mp, gateway } = provider();
    await expect(mp.parseWebhook(notification())).resolves.toEqual({
      kind: 'approved',
      orderId,
      providerPaymentId: '123456789',
      amountCents: 150050,
      currency: 'ARS',
    });
    expect(gateway.calls[0]?.url).toBe('https://api.mercadopago.com/v1/payments/123456789');
    expect(gateway.calls[0]?.headers.authorization).toBe('Bearer TEST-123');
  });

  it('rechaza firma inválida o ausente SIN consultar la API', async () => {
    const { mp, gateway } = provider();
    await expect(
      mp.parseWebhook(notification('123456789', { secret: 'otra-clave-cualquiera' })),
    ).rejects.toThrow('Firma inválida');
    await expect(mp.parseWebhook({ ...notification(), headers: {} })).rejects.toThrow(
      InvalidWebhookError,
    );
    // Firma válida para otro id: el id de la query no coincide con el firmado.
    const other = notification('999');
    await expect(
      mp.parseWebhook({ ...other, query: { 'data.id': '123456789', type: 'payment' } }),
    ).rejects.toThrow(InvalidWebhookError);
    expect(gateway.calls).toHaveLength(0);
  });

  it('rechaza si el id del cuerpo no es el firmado', async () => {
    const { mp } = provider();
    const request = notification();
    request.rawBody = Buffer.from(JSON.stringify({ type: 'payment', data: { id: '1' } }));
    await expect(mp.parseWebhook(request)).rejects.toThrow('no coincide');
  });

  it('ignora avisos que no son de pagos y el formato viejo (IPN)', async () => {
    const { mp, gateway } = provider();
    const request = notification();
    request.rawBody = Buffer.from(
      JSON.stringify({ type: 'merchant_order', data: { id: '123456789' } }),
    );
    await expect(mp.parseWebhook(request)).resolves.toMatchObject({ kind: 'ignored' });
    await expect(
      mp.parseWebhook({
        rawBody: Buffer.alloc(0),
        headers: {},
        query: { topic: 'payment', id: '1' },
      }),
    ).resolves.toMatchObject({ kind: 'ignored' });
    expect(gateway.calls).toHaveLength(0);
  });

  it('si la API de Mercado Pago falla, lanza PaymentProviderError (para reintentar)', async () => {
    const { mp } = provider({ message: 'error' }, 500);
    await expect(mp.parseWebhook(notification())).rejects.toThrow(PaymentProviderError);
  });
});

describe('Mercado Pago: estados del pago', () => {
  it('traduce cada estado', () => {
    const base = { ...approvedPayment };
    expect(mapMercadoPagoPayment({ ...base, status: 'rejected' })).toMatchObject({
      kind: 'rejected',
      orderId,
    });
    expect(mapMercadoPagoPayment({ ...base, status: 'refunded' })).toEqual({
      kind: 'reversed',
      providerPaymentId: '123456789',
      reason: 'refund',
    });
    expect(mapMercadoPagoPayment({ ...base, status: 'charged_back' })).toMatchObject({
      reason: 'chargeback',
    });
    expect(mapMercadoPagoPayment({ ...base, status: 'in_process' })).toMatchObject({
      kind: 'ignored',
    });
    expect(mapMercadoPagoPayment({ ...base, external_reference: 'otra-cosa' })).toMatchObject({
      kind: 'ignored',
    });
  });

  it('un pago aprobado con devolución parcial informa el total devuelto en centavos', () => {
    expect(
      mapMercadoPagoPayment({ ...approvedPayment, transaction_amount_refunded: 200.25 }),
    ).toMatchObject({ kind: 'approved', amountCents: 150050, refundedCents: 20025 });
    expect(
      mapMercadoPagoPayment({ ...approvedPayment, transaction_amount_refunded: 0 }),
    ).not.toHaveProperty('refundedCents');
  });

  it('convierte montos decimales a centavos enteros sin errores de redondeo', () => {
    expect(toCents(1500)).toBe(150000);
    expect(toCents(1500.5)).toBe(150050);
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents(19.99)).toBe(1999);
    expect(toCents(10.123)).toBeUndefined();
    expect(toCents(-5)).toBeUndefined();
    expect(toCents(Number.NaN)).toBeUndefined();
  });
});

describe('Mercado Pago: checkout', () => {
  it('crea la preferencia con el pedido como referencia y el aviso a nuestra API', async () => {
    const gateway = fakeGateway(() => ({
      body: {
        id: 'pref-1',
        init_point: 'https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=pref-1',
      },
    }));
    const mp = createMercadoPagoProvider({
      accessToken: 'TEST-123',
      webhookSecret: SECRET,
      notificationUrl: 'https://api.ejemplo.com/api/webhooks/payments/mercadopago',
      fetch: gateway.fetch,
    });
    const session = await mp.createCheckout({
      orderId,
      description: '1 foto',
      items: [{ id: randomUUID(), title: 'Foto 1', priceCents: 150050 }],
      totalCents: 150050,
      currency: 'ARS',
      payerEmail: 'a@b.com',
      returnUrl: 'https://web.com/pagos/resultado/x',
      cancelUrl: 'https://web.com/cuenta',
    });
    expect(session.checkoutUrl).toContain('pref_id=pref-1');

    const body = JSON.parse(gateway.calls[0]?.body ?? '{}') as {
      items: { unit_price: number; currency_id: string }[];
      external_reference: string;
      notification_url: string;
    };
    expect(body.items[0]).toMatchObject({ unit_price: 1500.5, currency_id: 'ARS' });
    expect(body.external_reference).toBe(orderId);
    expect(body.notification_url).toBe('https://api.ejemplo.com/api/webhooks/payments/mercadopago');
  });

  it('con descuento cobra el pedido en una sola línea por el total exacto', async () => {
    const gateway = fakeGateway(() => ({
      body: { id: 'pref-2', init_point: 'https://www.mercadopago.com.ar/checkout?pref_id=pref-2' },
    }));
    const mp = createMercadoPagoProvider({
      accessToken: 'TEST-123',
      webhookSecret: SECRET,
      notificationUrl: 'https://api.ejemplo.com/api/webhooks/payments/mercadopago',
      fetch: gateway.fetch,
    });
    await mp.createCheckout({
      orderId,
      description: '3 fotos (10 % de descuento)',
      items: [1, 2, 3].map((n) => ({
        id: randomUUID(),
        title: `Foto ${String(n)}`,
        priceCents: 100000,
      })),
      totalCents: 270000,
      currency: 'ARS',
      payerEmail: 'a@b.com',
      returnUrl: 'https://web.com/pagos/resultado/x',
      cancelUrl: 'https://web.com/cuenta',
    });
    const body = JSON.parse(gateway.calls[0]?.body ?? '{}') as {
      items: { title: string; unit_price: number; quantity: number }[];
    };
    expect(body.items).toEqual([
      expect.objectContaining({
        title: '3 fotos (10 % de descuento)',
        unit_price: 2700,
        quantity: 1,
      }),
    ]);
  });
});
