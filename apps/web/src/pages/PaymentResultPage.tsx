import type { Order, OrderStatus } from '@app/shared';
import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Button, ButtonLink } from '../components/ui/Button';
import { Notice } from '../components/ui/Notice';
import { Spinner } from '../components/ui/Spinner';
import { ErrorState, Loading } from '../components/ui/States';
import { cart, cartPanel } from '../features/cart/cart-store';
import { useOpenOriginal } from '../features/images/use-images';
import { useOrderUntilSettled } from '../features/orders/use-orders';
import { OrderReceipt } from '../features/payments/OrderReceipt';
import { ApiError, errorMessage } from '../lib/api-client';
import { peekReturnTo } from '../lib/return-to';
import { NotFoundPage } from './NotFoundPage';

const TITLES: Record<OrderStatus, string> = {
  PENDING: 'Confirmando tu pago',
  PAID: '¡Listo, son tuyas!',
  FAILED: 'El pago no se completó',
  REFUNDED: 'Pago devuelto',
};

/**
 * A esta página vuelve el usuario desde Mercado Pago (o desde la pasarela de prueba).
 * Las fotos NO se entregan por volver acá: se entregan cuando llega el aviso firmado de la
 * pasarela. Esta página espera ese aviso consultando el pedido y muestra el resultado.
 */
export function PaymentResultPage() {
  const { orderId = '' } = useParams();
  const result = useOrderUntilSettled(orderId);
  const order = result.data?.order;

  // Pagado: esas fotos salen del carrito (el resto de la selección, si había, queda).
  useEffect(() => {
    if (order?.status === 'PAID') cart.remove(order.items.map((item) => item.imageId));
  }, [order]);

  if (result.isPending) return <Loading label="Buscando tu pedido…" />;
  if (result.error instanceof ApiError && result.error.status === 404) return <NotFoundPage />;
  if (result.isError || !order) {
    return (
      <ErrorState message={errorMessage(result.error)} onRetry={() => void result.refetch()} />
    );
  }

  return (
    <OrderReceipt order={order} title={TITLES[order.status]}>
      <title>{TITLES[order.status]}</title>
      <Outcome order={order} gaveUp={result.gaveUp} onRetry={result.retry} />
    </OrderReceipt>
  );
}

function Outcome({
  order,
  gaveUp,
  onRetry,
}: {
  order: Order;
  gaveUp: boolean;
  onRetry: () => void;
}) {
  const returnTo = peekReturnTo();
  switch (order.status) {
    case 'PAID':
      return (
        <>
          <Notice tone="success">
            Pago acreditado. Las fotos ya están en “Mis fotos” en calidad original, sin marca de
            agua: las podés descargar cuando quieras.
          </Notice>
          <PaidPhotos order={order} />
          <div className="flex flex-wrap gap-3">
            <ButtonLink to="/mis-fotos">Ir a Mis fotos</ButtonLink>
            {returnTo && (
              <ButtonLink to={returnTo} variant="outline">
                Seguir viendo el evento
              </ButtonLink>
            )}
          </div>
        </>
      );
    case 'FAILED':
      return <Failed order={order} returnTo={returnTo} />;
    case 'REFUNDED':
      return (
        <>
          <Notice tone="info">
            Este pago fue devuelto, así que las fotos ya no están en tu cuenta.
          </Notice>
          <ButtonLink to="/cuenta?seccion=compras" variant="outline">
            Ver mis compras
          </ButtonLink>
        </>
      );
    case 'PENDING':
      return gaveUp ? (
        <>
          <Notice tone="info">
            Todavía no recibimos la confirmación de Mercado Pago. Si pagaste, las fotos aparecen
            solas en “Mis fotos” en cuanto llegue (algunos medios tardan unos minutos). Podés cerrar
            esta página.
          </Notice>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={onRetry}>
              Consultar de nuevo
            </Button>
            <ButtonLink to="/mis-fotos" variant="ghost">
              Ir a Mis fotos
            </ButtonLink>
          </div>
        </>
      ) : (
        <div role="status" className="space-y-2">
          <p className="flex items-center gap-3 font-semibold">
            <Spinner className="size-5" /> Esperando la confirmación de Mercado Pago…
          </p>
          <p className="text-sm text-ink-soft">
            Suele tardar unos segundos. No hace falta que recargues la página.
          </p>
        </div>
      );
  }
}

/** Las fotos compradas, cada una con su descarga del original. */
function PaidPhotos({ order }: { order: Order }) {
  const original = useOpenOriginal();
  const [openingId, setOpeningId] = useState<string | null>(null);
  return (
    <div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {order.items.map((item) => (
          <li key={item.imageId} className="min-w-0">
            <span className="block border border-line bg-paper-raised p-1.5 shadow-[0_10px_20px_-16px_oklch(0_0_0/0.45)]">
              <span className="block aspect-[3/2] bg-paper-sunken">
                {item.thumbUrl && (
                  <img src={item.thumbUrl} alt="" className="size-full object-cover" />
                )}
              </span>
            </span>
            <p className="mt-2 truncate text-sm font-medium">{item.title}</p>
            <Button
              variant="ghost"
              size="sm"
              className="-ml-3.5"
              icon={<Download aria-hidden className="size-4" />}
              pending={original.isPending && openingId === item.imageId}
              aria-label={`Descargar original de ${item.title}`}
              onClick={() => {
                setOpeningId(item.imageId);
                original.open(item.imageId);
              }}
            >
              Descargar original
            </Button>
          </li>
        ))}
      </ul>
      {original.error && (
        <p role="alert" className="mt-3 text-sm font-semibold text-danger">
          {errorMessage(original.error)}
        </p>
      )}
    </div>
  );
}

/** Rechazado: nada se cobró. Se vuelve a armar el carrito con esas fotos para reintentar. */
function Failed({ order, returnTo }: { order: Order; returnTo: string | null }) {
  const navigate = useNavigate();
  return (
    <>
      <Notice tone="error">
        Mercado Pago no aprobó el pago y no se te cobró nada. Podés intentar de nuevo con otro
        medio: tu selección sigue en el carrito.
      </Notice>
      <div className="flex flex-wrap gap-3">
        <Button
          onClick={() => {
            cart.addItems(
              order.items
                .filter((item) => item.priceCents > 0)
                .map((item) => ({
                  id: item.imageId,
                  title: item.title,
                  thumbUrl: item.thumbUrl ?? '',
                  priceCents: item.priceCents,
                  number: null,
                })),
            );
            cartPanel.set(true);
            void navigate(returnTo ?? '/');
          }}
        >
          Volver a intentar
        </Button>
        <ButtonLink to={returnTo ?? '/#eventos'} variant="ghost">
          Seguir viendo fotos
        </ButtonLink>
      </div>
    </>
  );
}
