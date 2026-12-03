import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { hmac, safeEqual } from '../../lib/crypto.js';
import {
  type CheckoutRequest,
  type CheckoutSession,
  InvalidWebhookError,
  type PaymentEvent,
  type PaymentProvider,
  type WebhookRequest,
} from './payment-provider.js';

/**
 * Pasarela de PRUEBA. Imita a una real (estilo Stripe):
 * - El checkout es una página de la web (/pagos/prueba/:id) con botones "aprobar" / "rechazar".
 * - Los webhooks llegan firmados en la cabecera `X-Mock-Signature: t=<unix>,v1=<hmac>`,
 *   donde hmac = HMAC-SHA256(secreto, `${t}.${cuerpo}`). Se rechazan si tienen más de
 *   `toleranceSeconds` (evita que alguien reenvíe un webhook viejo capturado).
 * Está prohibida en producción (ver env.ts).
 */

export const MOCK_SIGNATURE_HEADER = 'x-mock-signature';

const mockWebhookSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['payment.approved', 'payment.rejected']),
  data: z.object({
    purchaseId: z.uuid(),
    paymentId: z.string().min(1).max(100),
    amountCents: z.number().int().positive(),
    currency: z.string().regex(/^[A-Z]{3}$/),
  }),
});
export type MockWebhookPayload = z.infer<typeof mockWebhookSchema>;

export interface MockProviderOptions {
  secret: string;
  appUrl: string;
  toleranceSeconds: number;
  /** Reloj inyectable para los tests. Devuelve segundos Unix. */
  now?: () => number;
}

export interface MockPaymentProvider extends PaymentProvider {
  readonly name: 'mock';
  /** Arma un webhook firmado, como lo mandaría la pasarela. */
  buildWebhook(payload: MockWebhookPayload): WebhookRequest;
}

function parseSignatureHeader(header: string | string[] | undefined) {
  if (typeof header !== 'string') return undefined;
  const parts = new Map(
    header.split(',').map((part) => {
      const [key = '', value = ''] = part.trim().split('=', 2);
      return [key, value];
    }),
  );
  const timestamp = Number(parts.get('t'));
  const signature = parts.get('v1');
  if (!Number.isSafeInteger(timestamp) || !signature) return undefined;
  return { timestamp, signature };
}

export function createMockProvider(options: MockProviderOptions): MockPaymentProvider {
  const now = options.now ?? (() => Math.floor(Date.now() / 1000));
  const sign = (timestamp: number, body: string) =>
    hmac(options.secret, `${String(timestamp)}.${body}`);

  function verifyAndParse({ rawBody, headers }: WebhookRequest): PaymentEvent {
    const parsedHeader = parseSignatureHeader(headers[MOCK_SIGNATURE_HEADER]);
    if (!parsedHeader) throw new InvalidWebhookError('Falta la firma o está mal formada');

    const { timestamp, signature } = parsedHeader;
    if (Math.abs(now() - timestamp) > options.toleranceSeconds) {
      throw new InvalidWebhookError('Webhook vencido');
    }
    const body = rawBody.toString('utf8');
    if (!safeEqual(signature, sign(timestamp, body))) {
      throw new InvalidWebhookError('Firma inválida');
    }

    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      throw new InvalidWebhookError('Cuerpo no es JSON');
    }
    const parsed = mockWebhookSchema.safeParse(json);
    if (!parsed.success) throw new InvalidWebhookError('Contenido inválido');

    const { type, data } = parsed.data;
    const event: PaymentEvent =
      type === 'payment.approved'
        ? {
            kind: 'approved',
            purchaseId: data.purchaseId,
            providerPaymentId: data.paymentId,
            amountCents: data.amountCents,
            currency: data.currency,
          }
        : { kind: 'rejected', purchaseId: data.purchaseId, providerPaymentId: data.paymentId };
    return event;
  }

  return {
    name: 'mock',

    createCheckout(request: CheckoutRequest): Promise<CheckoutSession> {
      return Promise.resolve({
        checkoutUrl: `${options.appUrl}/pagos/prueba/${request.purchaseId}`,
      });
    },

    parseWebhook(request: WebhookRequest): Promise<PaymentEvent> {
      try {
        return Promise.resolve(verifyAndParse(request));
      } catch (error) {
        return Promise.reject(error instanceof Error ? error : new Error(String(error)));
      }
    },

    buildWebhook(payload: MockWebhookPayload): WebhookRequest {
      const body = JSON.stringify(payload);
      const timestamp = now();
      return {
        rawBody: Buffer.from(body, 'utf8'),
        query: {},
        headers: {
          'content-type': 'application/json',
          [MOCK_SIGNATURE_HEADER]: `t=${String(timestamp)},v1=${sign(timestamp, body)}`,
        },
      };
    },
  };
}

/** Payload de un pago simulado para una compra. */
export function mockPaymentPayload(
  purchase: { id: string; priceCents: number; currency: string },
  outcome: 'approved' | 'rejected',
): MockWebhookPayload {
  return {
    id: `evt_${randomUUID()}`,
    type: outcome === 'approved' ? 'payment.approved' : 'payment.rejected',
    data: {
      purchaseId: purchase.id,
      paymentId: `mock_${randomUUID()}`,
      amountCents: purchase.priceCents,
      currency: purchase.currency,
    },
  };
}
