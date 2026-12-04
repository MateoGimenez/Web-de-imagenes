import type { IncomingHttpHeaders } from 'node:http';

/**
 * Contrato que cumple cada pasarela de pago (Mercado Pago, o la de prueba en desarrollo).
 * La pasarela NUNCA entrega fotos: solo crea el cobro y traduce sus webhooks a eventos.
 * Quien marca el pedido como pagado es PaymentsService, y solo con un evento de webhook con
 * firma verificada.
 */
export interface PaymentProvider {
  /** Nombre guardado en orders.provider y usado en la URL del webhook. */
  readonly name: string;

  /** Crea el cobro en la pasarela y devuelve la URL a la que hay que mandar al usuario. */
  createCheckout(request: CheckoutRequest): Promise<CheckoutSession>;

  /**
   * Verifica la firma del webhook y lo traduce a un evento.
   * Lanza InvalidWebhookError si la firma o el contenido no son válidos.
   */
  parseWebhook(request: WebhookRequest): Promise<PaymentEvent>;
}

export interface CheckoutItem {
  id: string;
  title: string;
  /** Precio en la unidad mínima de la moneda (centavos). */
  priceCents: number;
}

export interface CheckoutRequest {
  orderId: string;
  /** Resumen del pedido ("3 fotos"), para cuando se cobra en una sola línea. */
  description: string;
  /** Las fotos, con su precio sin descuento. */
  items: CheckoutItem[];
  /** Lo que hay que cobrar (ya con el descuento), en centavos. */
  totalCents: number;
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
      orderId: string;
      providerPaymentId: string;
      amountCents: number;
      currency: string;
      /** Total ya devuelto de este pago, si la pasarela lo informa junto con la aprobación. */
      refundedCents?: number;
    }
  | { kind: 'rejected'; orderId: string; providerPaymentId: string }
  /**
   * Un pago ya aprobado se devolvió (refund) o tuvo contracargo (chargeback):
   * hay que quitar las fotos. Se identifica por el id del pago, no del pedido.
   */
  | { kind: 'reversed'; providerPaymentId: string; reason: 'refund' | 'chargeback' }
  /**
   * Devolución parcial de un pago acreditado. `refundedCents` es el TOTAL devuelto hasta ahora
   * (no el de esta devolución), así repetir el aviso no suma dos veces. No quita fotos.
   */
  | { kind: 'partially_refunded'; providerPaymentId: string; refundedCents: number }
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
