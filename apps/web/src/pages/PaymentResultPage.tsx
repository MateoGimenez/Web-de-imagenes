import { Link, useParams } from 'react-router';
import { Alert } from '../components/form';
import { formatCoins, formatMoney } from '../features/wallet/format';
import { usePurchaseUntilSettled } from '../features/wallet/use-wallet';
import { ApiError, errorMessage } from '../lib/api-client';
import { NotFoundPage } from './NotFoundPage';

/**
 * A esta página vuelve el usuario desde Stripe o Mercado Pago.
 * Las coins NO se acreditan por volver acá: se acreditan cuando llega el aviso firmado de la
 * pasarela. Esta página solo espera ese aviso y muestra el resultado.
 */
export function PaymentResultPage() {
  const { purchaseId = '' } = useParams();
  const purchase = usePurchaseUntilSettled(purchaseId);

  if (purchase.isPending) return <p className="text-neutral-500">Cargando…</p>;
  if (purchase.error instanceof ApiError && purchase.error.status === 404) return <NotFoundPage />;
  if (purchase.isError) return <Alert tone="error">{errorMessage(purchase.error)}</Alert>;

  const { status, coins, priceCents, currency } = purchase.data.purchase;

  return (
    <section className="mx-auto max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-sm">
      <h1 className="text-xl font-semibold">
        {formatCoins(coins)} · {formatMoney(priceCents, currency)}
      </h1>
      <Result status={status} coins={coins} gaveUp={purchase.gaveUp} />
      <Link to="/cuenta" className="block text-center underline">
        Volver a mi cuenta
      </Link>
    </section>
  );
}

function Result({
  status,
  coins,
  gaveUp,
}: {
  status: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
  coins: number;
  gaveUp: boolean;
}) {
  switch (status) {
    case 'PAID':
      return <Alert tone="success">¡Listo! Se acreditaron {formatCoins(coins)}.</Alert>;
    case 'FAILED':
      return (
        <Alert tone="error">
          El pago no se completó. No se te cobró nada; podés intentarlo de nuevo desde tu cuenta.
        </Alert>
      );
    case 'REFUNDED':
      return <Alert tone="error">Este pago fue devuelto.</Alert>;
    case 'PENDING':
      return gaveUp ? (
        <p role="status">
          Todavía no recibimos la confirmación del pago. Si pagaste, las coins se van a acreditar
          solas en cuanto llegue (algunos medios de pago tardan). Podés cerrar esta página.
        </p>
      ) : (
        <p role="status" className="text-neutral-600">
          Esperando la confirmación del pago…
        </p>
      );
  }
}
