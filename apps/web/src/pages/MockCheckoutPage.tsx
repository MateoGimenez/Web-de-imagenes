import { useParams } from 'react-router';
import { Button } from '../components/ui/Button';
import { Notice } from '../components/ui/Notice';
import { ErrorState, Loading } from '../components/ui/States';
import { AfterPaymentLinks, PurchaseReceipt } from '../features/payments/PurchaseReceipt';
import { formatCoins } from '../features/wallet/format';
import { usePurchase, useSimulatePayment } from '../features/wallet/use-wallet';
import { ApiError, errorMessage } from '../lib/api-client';
import { NotFoundPage } from './NotFoundPage';

/**
 * Pasarela de PRUEBA: reemplaza a la página de Mercado Pago / Stripe mientras no hay una real.
 * Los botones le piden a la API que "mande" el webhook firmado; las coins se acreditan
 * por el mismo camino que con una pasarela de verdad.
 */
export function MockCheckoutPage() {
  const { purchaseId = '' } = useParams();
  const purchase = usePurchase(purchaseId);
  const simulate = useSimulatePayment(purchaseId);

  if (purchase.isPending) return <Loading />;
  if (purchase.error instanceof ApiError && purchase.error.status === 404) return <NotFoundPage />;
  if (purchase.isError) {
    return (
      <ErrorState message={errorMessage(purchase.error)} onRetry={() => void purchase.refetch()} />
    );
  }

  const current = simulate.data?.purchase ?? purchase.data.purchase;

  return (
    <PurchaseReceipt purchase={current} title="Pasarela de prueba">
      <title>Pasarela de prueba</title>
      <Notice tone="info">
        Esto simula el pago para probar la plataforma. No se cobra dinero real.
      </Notice>
      {simulate.isError && <Notice tone="error">{errorMessage(simulate.error)}</Notice>}
      {current.status === 'PENDING' ? (
        <div className="flex flex-wrap gap-3">
          <Button
            size="lg"
            pending={simulate.isPending && simulate.variables.outcome === 'approved'}
            disabled={simulate.isPending}
            onClick={() => {
              simulate.mutate({ outcome: 'approved' });
            }}
          >
            Aprobar pago
          </Button>
          <Button
            size="lg"
            variant="outline"
            pending={simulate.isPending && simulate.variables.outcome === 'rejected'}
            disabled={simulate.isPending}
            onClick={() => {
              simulate.mutate({ outcome: 'rejected' });
            }}
          >
            Rechazar
          </Button>
        </div>
      ) : (
        <>
          {current.status === 'PAID' ? (
            <Notice tone="success">¡Listo! Se acreditaron {formatCoins(current.coins)}.</Notice>
          ) : (
            <Notice tone="error">El pago no se completó. No se acreditaron coins.</Notice>
          )}
          <AfterPaymentLinks paid={current.status === 'PAID'} />
        </>
      )}
    </PurchaseReceipt>
  );
}
