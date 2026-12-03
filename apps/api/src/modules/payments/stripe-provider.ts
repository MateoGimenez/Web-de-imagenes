import { createHmac } from 'node:crypto';
import { isValidPriceForCurrency, wholeUnitsMessage } from '@app/shared';
import { z } from 'zod';
import { safeEqual } from '../../lib/crypto.js';
import {
  type CheckoutRequest,
  type CheckoutSession,
  InvalidWebhookError,
  type PaymentEvent,
  type PaymentProvider,
  PaymentProviderError,
  type WebhookRequest,
} from './payment-provider.js';
import {
  type FetchFn,
  isFreshTimestamp,
  parseSignatureHeader,
  requestJson,
} from './provider-http.js';

/**
 * Stripe Checkout (https://docs.stripe.com/payments/checkout).
 * - Se crea una Checkout Session y el usuario paga en la página de Stripe.
 * - Stripe avisa por webhook. Se verifica `Stripe-Signature: t=<unix>,v1=<hmac>` con
 *   HMAC-SHA256(secreto del endpoint, `${t}.${cuerpo}`) en hex, con tolerancia de tiempo.
 * - Eventos que usamos: checkout.session.completed / async_payment_succeeded (pagado),
 *   async_payment_failed / expired (no pagado), charge.refunded (devolución total o parcial),
 *   charge.dispute.created (contracargo) y charge.dispute.closed (contracargo ganado).
 */

export const STRIPE_SIGNATURE_HEADER = 'stripe-signature';
const STRIPE_API = 'https://api.stripe.com/v1';

/**
 * Montos de Stripe (https://docs.stripe.com/currencies). Nuestros precios están SIEMPRE en
 * centavos (1/100 de la unidad); Stripe usa la unidad más chica de cada moneda:
 * - Monedas sin decimales (JPY, CLP…): el monto va en unidades enteras (¥1.500 → 1500).
 * - ISK y UGX: tampoco tienen centavos, pero por compatibilidad Stripe los pide con dos
 *   decimales en 00 (5 ISK → 500).
 * - Monedas de tres decimales (BHD, KWD…): en milésimos (1,50 BHD → 1500).
 * - El resto: en centavos, igual que nosotros.
 */
const STRIPE_ZERO_DECIMAL = new Set([
  'BIF',
  'CLP',
  'DJF',
  'GNF',
  'JPY',
  'KMF',
  'KRW',
  'MGA',
  'PYG',
  'RWF',
  'VND',
  'VUV',
  'XAF',
  'XOF',
  'XPF',
]);
const STRIPE_THREE_DECIMAL = new Set(['BHD', 'JOD', 'KWD', 'OMR', 'TND']);

/** Centavos → monto de Stripe. Falla si el precio no se puede cobrar en esa moneda. */
export function toStripeAmount(priceCents: number, currency: string): number {
  const code = currency.toUpperCase();
  if (!isValidPriceForCurrency(priceCents, code)) {
    throw new PaymentProviderError(`Stripe: ${wholeUnitsMessage(code)}`);
  }
  if (STRIPE_ZERO_DECIMAL.has(code)) return priceCents / 100;
  if (STRIPE_THREE_DECIMAL.has(code)) return priceCents * 10;
  return priceCents;
}

/** Monto de Stripe → centavos (para comparar con el precio guardado de la compra). */
export function fromStripeAmount(amount: number, currency: string): number {
  const code = currency.toUpperCase();
  if (STRIPE_ZERO_DECIMAL.has(code)) return amount * 100;
  if (STRIPE_THREE_DECIMAL.has(code)) return Math.round(amount / 10);
  return amount;
}

export interface StripeProviderOptions {
  secretKey: string;
  webhookSecret: string;
  toleranceSeconds: number;
  fetch?: FetchFn;
  /** Reloj inyectable para los tests (segundos Unix). */
  now?: () => number;
}

const eventSchema = z.object({
  id: z.string(),
  type: z.string(),
  data: z.object({ object: z.record(z.string(), z.unknown()) }),
});

const sessionSchema = z.object({
  id: z.string(),
  client_reference_id: z.uuid().nullish(),
  payment_status: z.string(),
  amount_total: z.number().int().nullish(),
  currency: z.string().nullish(),
  payment_intent: z.string().nullish(),
});

const chargeSchema = z.object({
  payment_intent: z.string().nullish(),
  currency: z.string().nullish(),
  amount: z.number().int(),
  amount_refunded: z.number().int(),
  refunded: z.boolean(),
});

const disputeSchema = z.object({
  payment_intent: z.string().nullish(),
  status: z.string().optional(),
});

const checkoutResponseSchema = z.object({ id: z.string(), url: z.url() });

/** Firma que calcula Stripe (exportada para poder simular webhooks en los tests). */
export function stripeSignature(secret: string, timestamp: number, payload: string): string {
  return createHmac('sha256', secret)
    .update(`${String(timestamp)}.${payload}`)
    .digest('hex');
}

function verifySignature(
  request: WebhookRequest,
  options: StripeProviderOptions,
  nowSeconds: number,
): string {
  const parts = parseSignatureHeader(request.headers[STRIPE_SIGNATURE_HEADER]);
  const timestamp = Number(parts.get('t')?.[0]);
  const candidates = parts.get('v1') ?? [];
  if (candidates.length === 0 || !Number.isSafeInteger(timestamp)) {
    throw new InvalidWebhookError('Falta la firma de Stripe o está mal formada');
  }
  if (!isFreshTimestamp(timestamp, nowSeconds, options.toleranceSeconds)) {
    throw new InvalidWebhookError('Webhook vencido');
  }
  const payload = request.rawBody.toString('utf8');
  const expected = stripeSignature(options.webhookSecret, timestamp, payload);
  if (!candidates.some((candidate) => safeEqual(candidate, expected))) {
    throw new InvalidWebhookError('Firma inválida');
  }
  return payload;
}

/** Traduce un evento de Stripe (ya verificado) a nuestro evento de pago. */
export function mapStripeEvent(type: string, object: Record<string, unknown>): PaymentEvent {
  switch (type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const session = sessionSchema.parse(object);
      if (session.payment_status !== 'paid') {
        return {
          kind: 'ignored',
          reason: `pago todavía no acreditado (${session.payment_status})`,
        };
      }
      if (!session.client_reference_id || !session.payment_intent) {
        return { kind: 'ignored', reason: 'sesión sin compra asociada' };
      }
      if (typeof session.amount_total !== 'number' || !session.currency) {
        return { kind: 'ignored', reason: 'sesión sin monto' };
      }
      return {
        kind: 'approved',
        purchaseId: session.client_reference_id,
        providerPaymentId: session.payment_intent,
        amountCents: fromStripeAmount(session.amount_total, session.currency),
        currency: session.currency.toUpperCase(),
      };
    }
    case 'checkout.session.async_payment_failed':
    case 'checkout.session.expired': {
      const session = sessionSchema.parse(object);
      if (!session.client_reference_id) return { kind: 'ignored', reason: 'sesión sin compra' };
      return {
        kind: 'rejected',
        purchaseId: session.client_reference_id,
        providerPaymentId: session.payment_intent ?? session.id,
      };
    }
    case 'charge.refunded': {
      const charge = chargeSchema.parse(object);
      if (!charge.payment_intent) return { kind: 'ignored', reason: 'cargo sin pago' };
      // Devolución parcial: no se sabe cuántas coins quitar. Se anota para revisión manual.
      if (!charge.refunded || charge.amount_refunded < charge.amount) {
        if (charge.amount_refunded <= 0) return { kind: 'ignored', reason: 'cargo sin devolución' };
        return {
          kind: 'partially_refunded',
          providerPaymentId: charge.payment_intent,
          refundedCents: fromStripeAmount(charge.amount_refunded, charge.currency ?? ''),
        };
      }
      return { kind: 'reversed', providerPaymentId: charge.payment_intent, reason: 'refund' };
    }
    case 'charge.dispute.created': {
      const dispute = disputeSchema.parse(object);
      if (!dispute.payment_intent) return { kind: 'ignored', reason: 'disputa sin pago' };
      return { kind: 'reversed', providerPaymentId: dispute.payment_intent, reason: 'chargeback' };
    }
    case 'charge.dispute.closed': {
      // Las coins ya se quitaron al abrirse la disputa. Si se perdió, no hay nada más que hacer.
      const dispute = disputeSchema.parse(object);
      if (!dispute.payment_intent) return { kind: 'ignored', reason: 'disputa sin pago' };
      if (dispute.status !== 'won') {
        return { kind: 'ignored', reason: `disputa cerrada (${dispute.status ?? 'sin estado'})` };
      }
      return { kind: 'dispute_won', providerPaymentId: dispute.payment_intent };
    }
    default:
      return { kind: 'ignored', reason: `evento ${type} no usado` };
  }
}

export function createStripeProvider(options: StripeProviderOptions): PaymentProvider {
  const fetchFn = options.fetch ?? fetch;
  const now = options.now ?? (() => Math.floor(Date.now() / 1000));

  function parse(request: WebhookRequest): PaymentEvent {
    const payload = verifySignature(request, options, now());
    let json: unknown;
    try {
      json = JSON.parse(payload);
    } catch {
      throw new InvalidWebhookError('Cuerpo no es JSON');
    }
    const event = eventSchema.safeParse(json);
    if (!event.success) throw new InvalidWebhookError('Evento con formato inválido');
    try {
      return mapStripeEvent(event.data.type, event.data.data.object);
    } catch (error) {
      if (error instanceof z.ZodError) throw new InvalidWebhookError('Objeto con formato inválido');
      throw error;
    }
  }

  return {
    name: 'stripe',

    async createCheckout(request: CheckoutRequest): Promise<CheckoutSession> {
      const currency = request.currency.toUpperCase();
      const unitAmount = toStripeAmount(request.priceCents, currency);
      const form = new URLSearchParams({
        mode: 'payment',
        client_reference_id: request.purchaseId,
        customer_email: request.payerEmail,
        success_url: request.returnUrl,
        cancel_url: request.cancelUrl,
        'line_items[0][quantity]': '1',
        'line_items[0][price_data][currency]': currency.toLowerCase(),
        'line_items[0][price_data][unit_amount]': String(unitAmount),
        'line_items[0][price_data][product_data][name]': request.description,
        'metadata[purchase_id]': request.purchaseId,
        'payment_intent_data[metadata][purchase_id]': request.purchaseId,
      });
      const json = await requestJson(
        fetchFn,
        'Stripe checkout',
        `${STRIPE_API}/checkout/sessions`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${options.secretKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
            // Si el pedido se reintenta, Stripe devuelve la misma sesión en vez de crear otra.
            'Idempotency-Key': `checkout-${request.purchaseId}`,
          },
          body: form.toString(),
        },
      );
      const session = checkoutResponseSchema.safeParse(json);
      if (!session.success) throw new PaymentProviderError('Stripe checkout: respuesta inesperada');
      return { checkoutUrl: session.data.url };
    },

    parseWebhook(request: WebhookRequest): Promise<PaymentEvent> {
      try {
        return Promise.resolve(parse(request));
      } catch (error) {
        return Promise.reject(error instanceof Error ? error : new Error(String(error)));
      }
    },
  };
}
