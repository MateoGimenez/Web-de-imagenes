import { Link, useParams } from 'react-router';
import { Alert } from '../components/form';
import { formatCoins, formatMoney } from '../features/wallet/format';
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

  if (purchase.isPending) return <p className="text-neutral-500">Cargando…</p>;
  if (purchase.error instanceof ApiError && purchase.error.status === 404) return <NotFoundPage />;
  if (purchase.isError) return <Alert tone="error">{errorMessage(purchase.error)}</Alert>;

  const current = simulate.data?.purchase ?? purchase.data.purchase;

  return (
    <section className="mx-auto max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-sm">
      <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
        Pasarela de prueba: no se cobra dinero real.
      </p>
      <h1 className="text-xl font-semibold">Comprar {formatCoins(current.coins)}</h1>
      <p className="text-2xl font-semibold">{formatMoney(current.priceCents, current.currency)}</p>

      {simulate.isError && <Alert tone="error">{errorMessage(simulate.error)}</Alert>}

      {current.status === 'PENDING' ? (
        <div className="flex gap-3">
          <button
            type="button"
            disabled={simulate.isPending}
            onClick={() => {
              simulate.mutate({ outcome: 'approved' });
            }}
            className="flex-1 rounded-lg bg-neutral-900 px-4 py-2 font-medium text-white disabled:opacity-60"
          >
            Aprobar pago
          </button>
          <button
            type="button"
            disabled={simulate.isPending}
            onClick={() => {
              simulate.mutate({ outcome: 'rejected' });
            }}
            className="flex-1 rounded-lg border border-neutral-300 px-4 py-2 disabled:opacity-60"
          >
            Rechazar
          </button>
        </div>
      ) : (
        <>
          {current.status === 'PAID' ? (
            <Alert tone="success">¡Listo! Se acreditaron {formatCoins(current.coins)}.</Alert>
          ) : (
            <Alert tone="error">El pago no se completó.</Alert>
          )}
          <Link to="/cuenta" className="block text-center underline">
            Volver a mi cuenta
          </Link>
        </>
      )}
    </section>
  );
}
