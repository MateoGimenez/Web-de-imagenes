import type { IncomingHttpHeaders } from 'node:http';

/**
 * Contrato que cumple cada pasarela de pago (mock hoy; Mercado Pago o Stripe en la etapa 5).
 * La pasarela NUNCA mueve coins: solo crea el checkout y traduce sus webhooks a eventos.
 * Quien acredita es PaymentsService, y solo con un evento de webhook con firma verificada.
 */
export interface PaymentProvider {
  /** Nombre guardado en coin_purchases.provider y usado en la URL del webhook. */
  readonly name: string;

  /** Crea el cobro en la pasarela y devuelve la URL a la que hay que mandar al usuario. */
  createCheckout(request: CheckoutRequest): Promise<CheckoutSession>;

  /**
   * Verifica la firma del webhook y lo traduce a un evento.
   * Lanza InvalidWebhookError si la firma o el contenido no son válidos.
   */
  parseWebhook(request: WebhookRequest): Promise<PaymentEvent>;
}

export interface CheckoutRequest {
  purchaseId: string;
  description: string;
  coins: number;
  /** Precio en la unidad mínima de la moneda (centavos). */
  priceCents: number;
  currency: string;
  payerEmail: string;
  /** A dónde vuelve el usuario después de pagar (o de intentarlo). */
  returnUrl: string;
  /** A dónde vuelve si cancela en la pasarela. */
  cancelUrl: string;
}

export interface CheckoutSession {
  checkoutUrl: string;
}

export interface WebhookRequest {
  /** Cuerpo crudo, tal cual llegó: la firma se calcula sobre estos bytes. */
  rawBody: Buffer;
  headers: IncomingHttpHeaders;
  /** Parámetros de la URL (Mercado Pago firma `data.id`, que viene en la query). */
  query: Record<string, unknown>;
}

export type PaymentEvent =
  | {
      kind: 'approved';
      purchaseId: string;
      providerPaymentId: string;
      amountCents: number;
      currency: string;
    }
  | { kind: 'rejected'; purchaseId: string; providerPaymentId: string }
  /**
   * Un pago ya acreditado se devolvió (refund) o tuvo contracargo (chargeback):
   * hay que quitar las coins. Se identifica por el id del pago, no de la compra.
   */
  | { kind: 'reversed'; providerPaymentId: string; reason: 'refund' | 'chargeback' }
  /** Eventos que no nos interesan (la pasarela manda muchos tipos). */
  | { kind: 'ignored'; reason: string };

/**
 * La pasarela respondió con error o no respondió (al crear el checkout o al consultar un pago).
 * El mensaje es para los logs, nunca para el usuario.
 */
export class PaymentProviderError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'PaymentProviderError';
  }
}

/** Webhook con firma inválida, vencido o mal formado. Se responde 400 y no se procesa. */
export class InvalidWebhookError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidWebhookError';
  }
}
