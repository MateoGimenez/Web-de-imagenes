import type { Order } from '@app/shared';
import type { ReactNode } from 'react';
import { Container } from '../../components/ui/Layout';
import { formatPrice } from '../../lib/money';
import { orderCode } from './order-code';

const dateFormat = new Intl.DateTimeFormat('es-AR', { dateStyle: 'long', timeStyle: 'short' });
const photos = (n: number) => `${String(n)} ${n === 1 ? 'foto' : 'fotos'}`;

/**
 * Comprobante de un pedido: una hoja blanca impresa con filete fino y la sombra suave de un papel
 * apoyado sobre la pared. Arriba, el estado y lo que hay que hacer (`children`); abajo, el
 * detalle de las fotos y el total.
 */
export function OrderReceipt({
  order,
  title,
  children,
}: {
  order: Order;
  title: string;
  children: ReactNode;
}) {
  const price = (cents: number) => formatPrice(cents, order.currency);
  return (
    <Container className="py-12 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <p className="label-caps text-ink-muted">Pedido #{orderCode(order.id)}</p>
        <h1 className="mt-2 text-[clamp(2.25rem,5vw,3.25rem)] display">{title}</h1>
        <article className="mt-8 border border-line bg-paper-raised shadow-[0_22px_44px_-28px_oklch(0_0_0/0.4)]">
          <div className="space-y-6 border-b border-rule px-6 py-6 sm:px-8 sm:py-7">{children}</div>

          <section aria-label="Detalle del pedido" className="px-6 py-6 sm:px-8">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-semibold">{photos(order.items.length)}</h2>
              <p className="text-sm text-ink-muted">
                {dateFormat.format(new Date(order.paidAt ?? order.createdAt))}
              </p>
            </div>
            <ul className="mt-4 divide-y divide-rule border-y border-rule">
              {order.items.map((item) => (
                <li key={item.imageId} className="flex items-center gap-4 py-3">
                  <span className="block aspect-[3/2] w-16 shrink-0 border border-line bg-paper-sunken">
                    {item.thumbUrl && (
                      <img
                        src={item.thumbUrl}
                        alt=""
                        loading="lazy"
                        className="size-full object-cover"
                      />
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.title}</span>
                  <span className="text-sm font-semibold tabular-nums">
                    {price(item.priceCents)}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-1 text-sm">
              {order.discountCents > 0 && (
                <>
                  <div className="flex justify-between gap-4 text-ink-soft">
                    <dt>Subtotal</dt>
                    <dd className="tabular-nums">{price(order.subtotalCents)}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt>Descuento por cantidad ({order.discountPercent}%)</dt>
                    <dd className="tabular-nums">−{price(order.discountCents)}</dd>
                  </div>
                </>
              )}
              <div className="flex items-end justify-between gap-4 pt-2">
                <dt className="font-semibold">Total</dt>
                <dd className="text-[clamp(1.75rem,4vw,2.25rem)] numeral">
                  {price(order.totalCents)}
                </dd>
              </div>
            </dl>
          </section>
        </article>
      </div>
    </Container>
  );
}
