import type { Order } from '@app/shared';
import { ChevronDown } from 'lucide-react';
import { useCallback } from 'react';
import { Link } from 'react-router';
import { Button, ButtonLink } from '../../components/ui/Button';
import { EmptyState, ErrorState, Loading } from '../../components/ui/States';
import { errorMessage } from '../../lib/api-client';
import { formatPrice } from '../../lib/money';
import { useSite, whatsappLink } from '../site/use-site';
import { orderNumber, ORDER_STATUS } from './order-status';
import { useMyOrders } from './use-my-orders';

const dateTime = new Intl.DateTimeFormat('es-AR', { dateStyle: 'long', timeStyle: 'short' });
const count = new Intl.NumberFormat('es-AR');
const fotos = (n: number) => `${count.format(n)} ${n === 1 ? 'foto' : 'fotos'}`;

/** Cuántas miniaturas se muestran en el resumen de cada compra. */
const PREVIEW_THUMBS = 5;

/** Historial de compras: cada pedido con su estado, lo que se pagó y sus fotos. */
export function OrdersHistory() {
  const orders = useMyOrders();
  const site = useSite().data;
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = orders;
  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (orders.isPending) return <Loading label="Cargando tus compras…" />;
  if (orders.isError) {
    return (
      <ErrorState message={errorMessage(orders.error)} onRetry={() => void orders.refetch()} />
    );
  }
  const items = orders.data.pages.flatMap((page) => page.items);
  if (items.length === 0) {
    return (
      <EmptyState
        title="Todavía no compraste fotos"
        action={<ButtonLink to="/#eventos">Ver los eventos</ButtonLink>}
      >
        Cuando pagues un carrito con Mercado Pago, la compra va a aparecer acá con su detalle.
      </EmptyState>
    );
  }

  return (
    <div className="space-y-8">
      <ol aria-label="Tus compras" className="divide-y divide-rule border-y border-line">
        {items.map((order) => (
          <li key={order.id}>
            <OrderRow order={order} whatsappNumber={site?.whatsappNumber ?? null} />
          </li>
        ))}
      </ol>
      {hasNextPage && (
        <div className="flex justify-center">
          <Button variant="outline" pending={isFetchingNextPage} onClick={loadMore}>
            Ver compras anteriores
          </Button>
        </div>
      )}
    </div>
  );
}

function OrderRow({ order, whatsappNumber }: { order: Order; whatsappNumber: string | null }) {
  const status = ORDER_STATUS[order.status];
  const number = orderNumber(order.id);
  const shown = order.items.slice(0, PREVIEW_THUMBS);
  const extra = order.items.length - shown.length;

  return (
    // Desplegable nativo: se abre con teclado y lector de pantalla sin código extra.
    <details className="group/order">
      <summary className="flex cursor-pointer list-none flex-col gap-4 py-5 outline-offset-4 sm:flex-row sm:items-center sm:gap-6 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="font-semibold">{dateTime.format(new Date(order.createdAt))}</span>
            <StatusMark status={order.status} />
          </p>
          <p className="text-sm text-ink-soft">
            <span className="tabular-nums">{fotos(order.items.length)}</span> · Compra{' '}
            <span className="font-mono text-xs tracking-wide">{number}</span>
          </p>
        </div>
        <div aria-hidden className="flex items-center gap-1.5">
          {shown.map((item) => (
            <Thumb key={item.imageId} url={item.thumbUrl} className="size-11 sm:size-12" />
          ))}
          {extra > 0 && (
            <span className="flex size-11 items-center justify-center border border-line text-xs font-semibold text-ink-soft tabular-nums sm:size-12">
              +{count.format(extra)}
            </span>
          )}
        </div>
        <div className="flex items-center justify-between gap-4 sm:w-44 sm:justify-end">
          <span className="text-lg font-semibold tabular-nums">
            {formatPrice(order.totalCents, order.currency)}
          </span>
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-ink-soft group-hover/order:text-ink">
            <span className="group-open/order:hidden">Detalle</span>
            <span className="hidden group-open/order:inline">Cerrar</span>
            <ChevronDown
              aria-hidden
              className="size-4 transition-transform duration-300 group-open/order:rotate-180 motion-reduce:transition-none"
            />
          </span>
        </div>
      </summary>

      <div className="grid gap-8 pb-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <ul aria-label={`Fotos de la compra ${number}`} className="divide-y divide-rule">
          {order.items.map((item) => (
            <li key={item.imageId} className="flex items-center gap-4 py-3">
              <Thumb url={item.thumbUrl} className="h-14 w-20 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{item.title}</p>
                {item.albumSlug && (
                  <Link
                    to={`/eventos/${item.albumSlug}?foto=${item.imageId}`}
                    className="text-sm text-ink-soft underline-offset-4 hover:text-ink hover:underline"
                  >
                    Ver en el evento
                  </Link>
                )}
              </div>
              <span className="text-sm tabular-nums">
                {formatPrice(item.priceCents, order.currency)}
              </span>
            </li>
          ))}
        </ul>

        <div className="space-y-5">
          <dl className="space-y-2 border-t border-line pt-4 text-sm">
            <Line label="Subtotal" value={formatPrice(order.subtotalCents, order.currency)} />
            {order.discountCents > 0 && (
              <Line
                label={`Descuento por cantidad (${String(order.discountPercent)}%)`}
                value={`− ${formatPrice(order.discountCents, order.currency)}`}
              />
            )}
            <div className="flex justify-between gap-4 border-t border-line pt-3 text-base font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatPrice(order.totalCents, order.currency)}</dd>
            </div>
          </dl>
          <p className="text-sm text-ink-soft">{status.help}</p>
          <div className="flex flex-wrap gap-3">
            {order.status === 'PAID' && (
              <ButtonLink to="/cuenta" variant="ink" size="sm">
                Ir a mis fotos
              </ButtonLink>
            )}
            {order.status === 'PENDING' && (
              <ButtonLink to={`/pagos/resultado/${order.id}`} variant="ink" size="sm">
                Ver el estado del pago
              </ButtonLink>
            )}
            {whatsappNumber && (
              <a
                href={whatsappLink(
                  whatsappNumber,
                  `Hola, tengo una consulta sobre mi compra ${number}.`,
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center text-sm font-semibold underline-offset-4 hover:underline"
              >
                Consultar por esta compra
              </a>
            )}
          </div>
        </div>
      </div>
    </details>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

function Thumb({ url, className }: { url: string | null; className: string }) {
  return url ? (
    <img
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      className={`border border-line bg-paper-sunken object-cover ${className}`}
    />
  ) : (
    // La foto ya no está publicada: queda el lugar, sin imagen.
    <span className={`block border border-dashed border-line bg-paper-sunken ${className}`} />
  );
}

/** Estado de la compra: texto claro, nunca solo un color. */
export function StatusMark({ status }: { status: Order['status'] }) {
  const { label, tone } = ORDER_STATUS[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 border px-2 py-0.5 text-xs font-semibold ${tone}`}
    >
      {label}
    </span>
  );
}
