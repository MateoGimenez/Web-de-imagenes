import { createHmac } from 'node:crypto';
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
import { type FetchFn, parseSignatureHeader, requestJson } from './provider-http.js';

/**
 * Mercado Pago Checkout Pro (https://www.mercadopago.com.ar/developers/es/docs/checkout-pro).
 * - Se crea una "preferencia" y el usuario paga en la página de Mercado Pago.
 * - Mercado Pago avisa por webhook con `x-signature: ts=<ts>,v1=<hmac>`, donde
 *   hmac = HMAC-SHA256(clave secreta, `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`) en hex.
 * - El aviso solo trae el id del pago: el estado, el monto y el pedido se consultan a la API
 *   de Mercado Pago con el access token. Por eso un aviso repetido o viejo no es peligroso:
 *   lo que vale es lo que responde la API en ese momento (no se aplica tolerancia de tiempo).
 */

export const MP_SIGNATURE_HEADER = 'x-signature';
export const MP_REQUEST_ID_HEADER = 'x-request-id';
const MP_API = 'https://api.mercadopago.com';

export interface MercadoPagoProviderOptions {
  accessToken: string;
  webhookSecret: string;
  /** URL pública a la que Mercado Pago manda los avisos de cada pedido. */
  notificationUrl: string;
  fetch?: FetchFn;
}

const notificationSchema = z.object({
  type: z.string().optional(),
  data: z.object({ id: z.union([z.string(), z.number()]) }).optional(),
});

const paymentSchema = z.object({
  id: z.union([z.string(), z.number()]),
  status: z.string(),
  external_reference: z.string().nullish(),
  transaction_amount: z.number(),
  /** Total devuelto (las devoluciones parciales dejan el pago en `approved`). */
  transaction_amount_refunded: z.number().optional(),
  currency_id: z.string(),
});
type MercadoPagoPayment = z.infer<typeof paymentSchema>;

const preferenceResponseSchema = z.object({ id: z.string(), init_point: z.url() });

/** Firma que calcula Mercado Pago (exportada para simular avisos en los tests). */
export function mercadoPagoSignature(
  secret: string,
  parts: { dataId?: string; requestId?: string; ts: string },
): string {
  let manifest = '';
  if (parts.dataId) manifest += `id:${parts.dataId};`;
  if (parts.requestId) manifest += `request-id:${parts.requestId};`;
  manifest += `ts:${parts.ts};`;
  return createHmac('sha256', secret).update(manifest).digest('hex');
}

/** `data.id` llega en la query. Si es alfanumérico, Mercado Pago lo firma en minúsculas. */
function queryDataId(query: Record<string, unknown>): string | undefined {
  const nested = query.data;
  const raw =
    query['data.id'] ??
    (typeof nested === 'object' && nested !== null && 'id' in nested ? nested.id : undefined);
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 64) return undefined;
  return /^[a-z0-9]+$/i.test(raw) ? raw.toLowerCase() : raw;
}

function verifySignature(request: WebhookRequest, secret: string): string {
  const parts = parseSignatureHeader(request.headers[MP_SIGNATURE_HEADER]);
  const ts = parts.get('ts')?.[0];
  const v1 = parts.get('v1')?.[0];
  const dataId = queryDataId(request.query);
  if (!ts || !v1 || !dataId) {
    throw new InvalidWebhookError('Falta la firma de Mercado Pago o está mal formada');
  }
  const requestId = request.headers[MP_REQUEST_ID_HEADER];
  const expected = mercadoPagoSignature(secret, {
    dataId,
    ...(typeof requestId === 'string' && requestId && { requestId }),
    ts,
  });
  if (!safeEqual(v1, expected)) throw new InvalidWebhookError('Firma inválida');
  return dataId;
}

/** Monto decimal de Mercado Pago (p. ej. 1500.5) → centavos enteros. */
export function toCents(amount: number): number | undefined {
  if (!Number.isFinite(amount) || amount <= 0) return undefined;
  const cents = Math.round(amount * 100);
  // Si tenía más de 2 decimales, no es un monto que hayamos cobrado nosotros.
  return Math.abs(cents - amount * 100) < 1e-6 ? cents : undefined;
}

/** Traduce el estado de un pago de Mercado Pago a nuestro evento. */
export function mapMercadoPagoPayment(payment: MercadoPagoPayment): PaymentEvent {
  const providerPaymentId = String(payment.id);
  const orderId = z.uuid().safeParse(payment.external_reference);
  switch (payment.status) {
    case 'approved': {
      const amountCents = toCents(payment.transaction_amount);
      if (!orderId.success || amountCents === undefined) {
        return { kind: 'ignored', reason: 'pago sin pedido asociado o monto inválido' };
      }
      const refundedCents = toCents(payment.transaction_amount_refunded ?? 0);
      return {
        kind: 'approved',
        orderId: orderId.data,
        providerPaymentId,
        amountCents,
        currency: payment.currency_id.toUpperCase(),
        ...(refundedCents !== undefined && { refundedCents }),
      };
    }
    case 'rejected':
    case 'cancelled':
      if (!orderId.success) return { kind: 'ignored', reason: 'pago sin pedido asociado' };
      return { kind: 'rejected', orderId: orderId.data, providerPaymentId };
    case 'refunded':
      return { kind: 'reversed', providerPaymentId, reason: 'refund' };
    case 'charged_back':
      return { kind: 'reversed', providerPaymentId, reason: 'chargeback' };
    default:
      // pending, in_process, authorized, in_mediation: todavía no hay nada que hacer.
      return { kind: 'ignored', reason: `pago en estado ${payment.status}` };
  }
}

export function createMercadoPagoProvider(options: MercadoPagoProviderOptions): PaymentProvider {
  const fetchFn = options.fetch ?? fetch;
  const authHeader = { Authorization: `Bearer ${options.accessToken}` };

  async function fetchPayment(paymentId: string): Promise<MercadoPagoPayment> {
    const json = await requestJson(
      fetchFn,
      'Mercado Pago pago',
      `${MP_API}/v1/payments/${encodeURIComponent(paymentId)}`,
      { method: 'GET', headers: authHeader },
    );
    const payment = paymentSchema.safeParse(json);
    if (!payment.success) throw new PaymentProviderError('Mercado Pago pago: respuesta inesperada');
    return payment.data;
  }

  return {
    name: 'mercadopago',

    async createCheckout(request: CheckoutRequest): Promise<CheckoutSession> {
      const currency = request.currency.toUpperCase();
      const subtotal = request.items.reduce((sum, item) => sum + item.priceCents, 0);
      // Sin descuento, una línea por foto. Con descuento, una sola línea con el total: así lo
      // que cobra Mercado Pago es exactamente el total del pedido (sin redondeos por línea).
      const items =
        subtotal === request.totalCents
          ? request.items.map((item) => ({
              id: item.id,
              title: item.title.slice(0, 250),
              quantity: 1,
              // Mercado Pago usa montos decimales; el nuestro está en centavos enteros.
              unit_price: item.priceCents / 100,
              currency_id: currency,
            }))
          : [
              {
                id: request.orderId,
                title: request.description.slice(0, 250),
                quantity: 1,
                unit_price: request.totalCents / 100,
                currency_id: currency,
              },
            ];
      const body = {
        items,
        external_reference: request.orderId,
        payer: { email: request.payerEmail },
        back_urls: {
          success: request.returnUrl,
          pending: request.returnUrl,
          failure: request.returnUrl,
        },
        auto_return: 'approved',
        notification_url: options.notificationUrl,
        metadata: { order_id: request.orderId },
      };
      const json = await requestJson(
        fetchFn,
        'Mercado Pago preferencia',
        `${MP_API}/checkout/preferences`,
        {
          method: 'POST',
          headers: {
            ...authHeader,
            'Content-Type': 'application/json',
            'X-Idempotency-Key': `checkout-${request.orderId}`,
          },
          body: JSON.stringify(body),
        },
      );
      const preference = preferenceResponseSchema.safeParse(json);
      if (!preference.success) {
        throw new PaymentProviderError('Mercado Pago preferencia: respuesta inesperada');
      }
      return { checkoutUrl: preference.data.init_point };
    },

    async parseWebhook(request: WebhookRequest): Promise<PaymentEvent> {
      // Formato viejo (IPN: ?topic=...&id=...): no viene firmado y no lo usamos.
      if (request.query.topic !== undefined && request.query.type === undefined) {
        return { kind: 'ignored', reason: 'aviso IPN (formato viejo) sin firma' };
      }
      const dataId = verifySignature(request, options.webhookSecret);

      let json: unknown = {};
      if (request.rawBody.length > 0) {
        try {
          json = JSON.parse(request.rawBody.toString('utf8'));
        } catch {
          throw new InvalidWebhookError('Cuerpo no es JSON');
        }
      }
      const notification = notificationSchema.safeParse(json);
      if (!notification.success) throw new InvalidWebhookError('Aviso con formato inválido');
      const type = notification.data.type ?? request.query.type;
      if (type !== 'payment') return { kind: 'ignored', reason: `aviso de tipo ${String(type)}` };
      // El id firmado (query) tiene que ser el mismo que el del cuerpo.
      const bodyId = notification.data.data?.id;
      if (bodyId !== undefined && String(bodyId).toLowerCase() !== dataId.toLowerCase()) {
        throw new InvalidWebhookError('El id del cuerpo no coincide con el firmado');
      }

      return mapMercadoPagoPayment(await fetchPayment(dataId));
    },
  };
}
