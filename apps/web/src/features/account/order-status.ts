import type { Order } from '@app/shared';

/** Cómo se lee cada estado de una compra: etiqueta, explicación y su tono. */
export const ORDER_STATUS: Record<Order['status'], { label: string; help: string; tone: string }> =
  {
    PAID: {
      label: 'Pagado',
      help: 'Pago acreditado. Las fotos ya están en tu cuenta, en original y sin marca de agua.',
      tone: 'border-ok bg-ok-soft text-ok',
    },
    PENDING: {
      label: 'Esperando el pago',
      help: 'Mercado Pago todavía no nos confirmó el pago. Si ya pagaste, puede tardar unos minutos; si no, podés terminarlo desde el estado del pago.',
      tone: 'border-ink/60 text-ink',
    },
    FAILED: {
      label: 'Rechazado',
      help: 'El pago no se completó y no se cobró nada. Las fotos siguen en el evento: podés sumarlas al carrito y volver a intentar.',
      tone: 'border-danger bg-danger-soft text-danger',
    },
    REFUNDED: {
      label: 'Devuelto',
      help: 'Devolvimos el dinero de esta compra, así que sus fotos ya no están en tu cuenta.',
      tone: 'border-line bg-paper-sunken text-ink-soft',
    },
  };

/**
 * Número corto para nombrar la compra al consultar ("A1B2-C3D4"). Sale del final del id: el
 * principio de un UUID v7 es la hora, y dos compras seguidas lo comparten.
 */
export function orderNumber(id: string): string {
  const hex = id.replace(/-/g, '').slice(-8).toUpperCase();
  return `${hex.slice(0, 4)}-${hex.slice(4)}`;
}
