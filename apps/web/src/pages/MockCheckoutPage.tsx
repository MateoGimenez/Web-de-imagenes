import { useNavigate, useParams } from 'react-router';
import { Button } from '../components/ui/Button';
import { Notice } from '../components/ui/Notice';
import { ErrorState, Loading } from '../components/ui/States';
import { useOrder, useSimulatePayment } from '../features/orders/use-orders';
import { OrderReceipt } from '../features/payments/OrderReceipt';
import { ApiError, errorMessage } from '../lib/api-client';
import { formatPrice } from '../lib/money';
import { NotFoundPage } from './NotFoundPage';

/**
 * Pasarela de PRUEBA (PAYMENT_PROVIDER=mock): reemplaza a la página de Mercado Pago en
 * desarrollo. Los botones le piden a la API que "mande" el aviso firmado; las fotos se entregan
 * por el mismo camino que con Mercado Pago. Después se sigue a la página de resultado, como
 * cuando Mercado Pago devuelve al usuario.
 */
export function MockCheckoutPage() {
  const { orderId = '' } = useParams();
  const order = useOrder(orderId);
  const simulate = useSimulatePayment(orderId);
  const navigate = useNavigate();

  if (order.isPending) return <Loading />;
  if (order.error instanceof ApiError && order.error.status === 404) return <NotFoundPage />;
  if (order.isError) {
    return <ErrorState message={errorMessage(order.error)} onRetry={() => void order.refetch()} />;
  }

  const current = simulate.data?.order ?? order.data.order;
  const resultPath = `/pagos/resultado/${encodeURIComponent(current.id)}`;
  const pay = (outcome: 'approved' | 'rejected') => {
    simulate.mutate(
      { outcome },
      {
        onSuccess: () => {
          void navigate(resultPath, { replace: true });
        },
      },
    );
  };

  return (
    <OrderReceipt order={current} title="Pasarela de prueba">
      <title>Pasarela de prueba</title>
      <Notice tone="info">
        Esto simula Mercado Pago para probar la tienda. No se cobra dinero real.
      </Notice>
      {simulate.isError && <Notice tone="error">{errorMessage(simulate.error)}</Notice>}
      {current.status === 'PENDING' ? (
        <div className="flex flex-wrap gap-3">
          <Button
            size="lg"
            pending={simulate.isPending && simulate.variables.outcome === 'approved'}
            disabled={simulate.isPending}
            onClick={() => {
              pay('approved');
            }}
          >
            Aprobar pago de {formatPrice(current.totalCents, current.currency)}
          </Button>
          <Button
            size="lg"
            variant="outline"
            pending={simulate.isPending && simulate.variables.outcome === 'rejected'}
            disabled={simulate.isPending}
            onClick={() => {
              pay('rejected');
            }}
          >
            Rechazar
          </Button>
        </div>
      ) : (
        <Button
          variant="outline"
          onClick={() => {
            void navigate(resultPath, { replace: true });
          }}
        >
          Ver el resultado
        </Button>
      )}
    </OrderReceipt>
  );
}
