import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fakeGateway } from '../../../test/fake-gateway.js';
import { InvalidWebhookError, PaymentProviderError } from './payment-provider.js';
import {
  createStripeProvider,
  fromStripeAmount,
  mapStripeEvent,
  STRIPE_SIGNATURE_HEADER,
  stripeSignature,
  toStripeAmount,
} from './stripe-provider.js';

const NOW = 1_800_000_000;
const SECRET = 'whsec_test_secreto';
const purchaseId = randomUUID();

function provider(fetchFn?: typeof fetch) {
  return createStripeProvider({
    secretKey: 'sk_test_123',
    webhookSecret: SECRET,
    toleranceSeconds: 300,
    now: () => NOW,
    ...(fetchFn && { fetch: fetchFn }),
  });
}

function signed(payload: unknown, options: { secret?: string; timestamp?: number } = {}) {
  const body = JSON.stringify(payload);
  const t = options.timestamp ?? NOW;
  return {
    rawBody: Buffer.from(body),
    query: {},
    headers: {
      [STRIPE_SIGNATURE_HEADER]: `t=${String(t)},v1=${stripeSignature(options.secret ?? SECRET, t, body)}`,
    },
  };
}

const paidSession = {
  id: 'cs_test_1',
  client_reference_id: purchaseId,
  payment_status: 'paid',
  amount_total: 150000,
  currency: 'ars',
  payment_intent: 'pi_123',
};
const completed = {
  id: 'evt_1',
  type: 'checkout.session.completed',
  data: { object: paidSession },
};

describe('Stripe: firma del webhook', () => {
  it('acepta un evento bien firmado', async () => {
    await expect(provider().parseWebhook(signed(completed))).resolves.toEqual({
      kind: 'approved',
      purchaseId,
      providerPaymentId: 'pi_123',
      amountCents: 150000,
      currency: 'ARS',
    });
  });

  it('acepta si alguna de varias firmas v1 coincide (rotación del secreto)', async () => {
    const request = signed(completed);
    const header = request.headers[STRIPE_SIGNATURE_HEADER];
    request.headers[STRIPE_SIGNATURE_HEADER] = `${header},v1=${'0'.repeat(64)}`;
    await expect(provider().parseWebhook(request)).resolves.toMatchObject({ kind: 'approved' });
  });

  it('rechaza firma con otro secreto, cuerpo modificado, sin firma o vencida', async () => {
    const stripe = provider();
    await expect(stripe.parseWebhook(signed(completed, { secret: 'whsec_otro' }))).rejects.toThrow(
      'Firma inválida',
    );

    const tampered = signed(completed);
    tampered.rawBody = Buffer.from(tampered.rawBody.toString().replace('150000', '1'));
    await expect(stripe.parseWebhook(tampered)).rejects.toThrow(InvalidWebhookError);

    await expect(stripe.parseWebhook({ ...signed(completed), headers: {} })).rejects.toThrow(
      InvalidWebhookError,
    );
    await expect(stripe.parseWebhook(signed(completed, { timestamp: NOW - 301 }))).rejects.toThrow(
      'vencido',
    );
  });

  it('rechaza un objeto firmado pero con formato inesperado', async () => {
    const weird = { ...completed, data: { object: { ...paidSession, amount_total: 'mucho' } } };
    await expect(provider().parseWebhook(signed(weird))).rejects.toThrow(InvalidWebhookError);
  });
});

describe('Stripe: traducción de eventos', () => {
  it('sesión completada pero sin pagar (pago asincrónico) se ignora', () => {
    expect(
      mapStripeEvent('checkout.session.completed', { ...paidSession, payment_status: 'unpaid' }),
    ).toMatchObject({ kind: 'ignored' });
    expect(mapStripeEvent('checkout.session.async_payment_succeeded', paidSession)).toMatchObject({
      kind: 'approved',
    });
  });

  it('pago asincrónico fallido o sesión vencida = rechazado', () => {
    for (const type of ['checkout.session.async_payment_failed', 'checkout.session.expired']) {
      expect(mapStripeEvent(type, { ...paidSession, payment_status: 'unpaid' })).toEqual({
        kind: 'rejected',
        purchaseId,
        providerPaymentId: 'pi_123',
      });
    }
  });

  it('devolución total y contracargo revierten; devolución parcial se anota con el total', () => {
    const charge = {
      payment_intent: 'pi_123',
      amount: 1000,
      amount_refunded: 1000,
      refunded: true,
    };
    expect(mapStripeEvent('charge.refunded', charge)).toEqual({
      kind: 'reversed',
      providerPaymentId: 'pi_123',
      reason: 'refund',
    });
    expect(
      mapStripeEvent('charge.refunded', { ...charge, amount_refunded: 500, refunded: false }),
    ).toEqual({ kind: 'partially_refunded', providerPaymentId: 'pi_123', refundedCents: 500 });
    expect(
      mapStripeEvent('charge.refunded', { ...charge, amount_refunded: 0, refunded: false }),
    ).toMatchObject({ kind: 'ignored' });
    expect(mapStripeEvent('charge.dispute.created', { payment_intent: 'pi_123' })).toEqual({
      kind: 'reversed',
      providerPaymentId: 'pi_123',
      reason: 'chargeback',
    });
  });

  it('solo una disputa cerrada a favor cuenta como contracargo ganado', () => {
    expect(
      mapStripeEvent('charge.dispute.closed', { payment_intent: 'pi_123', status: 'won' }),
    ).toEqual({ kind: 'dispute_won', providerPaymentId: 'pi_123' });
    for (const status of ['lost', 'warning_closed', undefined]) {
      expect(
        mapStripeEvent('charge.dispute.closed', { payment_intent: 'pi_123', status }),
      ).toMatchObject({ kind: 'ignored' });
    }
  });

  it('otros eventos se ignoran', () => {
    expect(mapStripeEvent('customer.created', {})).toMatchObject({ kind: 'ignored' });
  });
});

describe('Stripe: checkout', () => {
  const request = {
    purchaseId,
    description: 'Paquete chico',
    coins: 100,
    priceCents: 150000,
    currency: 'ARS',
    payerEmail: 'a@b.com',
    returnUrl: `https://web.com/pagos/resultado/${purchaseId}`,
    cancelUrl: 'https://web.com/cuenta',
  };

  it('crea la sesión con el precio en centavos y la compra como referencia', async () => {
    const gateway = fakeGateway(() => ({
      body: { id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' },
    }));
    const session = await provider(gateway.fetch).createCheckout(request);
    expect(session.checkoutUrl).toBe('https://checkout.stripe.com/c/pay/cs_test_1');

    const [call] = gateway.calls;
    expect(call?.url).toBe('https://api.stripe.com/v1/checkout/sessions');
    expect(call?.headers.authorization).toBe('Bearer sk_test_123');
    expect(call?.headers['idempotency-key']).toBe(`checkout-${purchaseId}`);
    const form = new URLSearchParams(call?.body);
    expect(form.get('mode')).toBe('payment');
    expect(form.get('client_reference_id')).toBe(purchaseId);
    expect(form.get('line_items[0][price_data][unit_amount]')).toBe('150000');
    expect(form.get('line_items[0][price_data][currency]')).toBe('ars');
    expect(form.get('success_url')).toBe(request.returnUrl);
  });

  it('errores de Stripe o monedas sin decimales lanzan PaymentProviderError', async () => {
    const failing = fakeGateway(() => ({ status: 401, body: { error: { message: 'bad key' } } }));
    await expect(provider(failing.fetch).createCheckout(request)).rejects.toThrow(
      PaymentProviderError,
    );
    // ¥1.500,50 no existe: se rechaza sin llamar a Stripe.
    await expect(
      provider().createCheckout({ ...request, priceCents: 150_050, currency: 'JPY' }),
    ).rejects.toThrow(PaymentProviderError);
  });

  it('en monedas sin decimales manda el monto en unidades enteras', async () => {
    const gateway = fakeGateway(() => ({
      status: 200,
      body: { id: 'cs_test_2', url: 'https://checkout.stripe.com/c/pay/cs_test_2' },
    }));
    await provider(gateway.fetch).createCheckout({
      ...request,
      priceCents: 150_000,
      currency: 'jpy',
    });
    const form = new URLSearchParams(gateway.calls[0]?.body);
    expect(form.get('line_items[0][price_data][unit_amount]')).toBe('1500');
    expect(form.get('line_items[0][price_data][currency]')).toBe('jpy');
  });
});

describe('Stripe: montos según la moneda', () => {
  it('convierte centavos al formato de Stripe y de vuelta', () => {
    const cases: [string, number, number][] = [
      ['ARS', 150_050, 150_050], // dos decimales: igual
      ['JPY', 150_000, 1500], // sin decimales
      ['CLP', 990_000, 9900],
      ['ISK', 50_000, 50_000], // sin centavos, pero Stripe lo pide con 00
      ['UGX', 50_000, 50_000],
      ['KWD', 1_550, 15_500], // tres decimales
    ];
    for (const [currency, cents, stripe] of cases) {
      expect(toStripeAmount(cents, currency)).toBe(stripe);
      expect(fromStripeAmount(stripe, currency.toLowerCase())).toBe(cents);
    }
  });

  it('rechaza precios con centavos en monedas que no los tienen', () => {
    expect(() => toStripeAmount(150_050, 'JPY')).toThrow(PaymentProviderError);
    expect(() => toStripeAmount(50_001, 'ISK')).toThrow(PaymentProviderError);
  });

  it('el aviso de pago y las devoluciones vuelven a centavos', () => {
    expect(
      mapStripeEvent('checkout.session.completed', {
        ...paidSession,
        amount_total: 1500,
        currency: 'jpy',
      }),
    ).toMatchObject({ kind: 'approved', amountCents: 150_000, currency: 'JPY' });
    expect(
      mapStripeEvent('charge.refunded', {
        payment_intent: 'pi_123',
        currency: 'jpy',
        amount: 1500,
        amount_refunded: 500,
        refunded: false,
      }),
    ).toEqual({ kind: 'partially_refunded', providerPaymentId: 'pi_123', refundedCents: 50_000 });
  });
});
