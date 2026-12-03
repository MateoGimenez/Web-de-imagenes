import type { CoinPurchaseStatus } from '@app/shared';
import { useParams } from 'react-router';
import { Notice } from '../components/ui/Notice';
import { Spinner } from '../components/ui/Spinner';
import { ErrorState, Loading } from '../components/ui/States';
import { AfterPaymentLinks, PurchaseReceipt } from '../features/payments/PurchaseReceipt';
import { formatCoins } from '../features/wallet/format';
import { usePurchaseUntilSettled } from '../features/wallet/use-wallet';
import { ApiError, errorMessage } from '../lib/api-client';
import { NotFoundPage } from './NotFoundPage';

const TITLES: Record<CoinPurchaseStatus, string> = {
  PENDING: 'Confirmando el pago',
  PAID: 'Pago acreditado',
  FAILED: 'El pago no se completó',
  REFUNDED: 'Pago devuelto',
};

/**
 * A esta página vuelve el usuario desde Stripe o Mercado Pago.
 * Las coins NO se acreditan por volver acá: se acreditan cuando llega el aviso firmado de la
 * pasarela. Esta página solo espera ese aviso y muestra el resultado.
 */
export function PaymentResultPage() {
  const { purchaseId = '' } = useParams();
  const purchase = usePurchaseUntilSettled(purchaseId);

  if (purchase.isPending) return <Loading />;
  if (purchase.error instanceof ApiError && purchase.error.status === 404) return <NotFoundPage />;
  if (purchase.isError) {
    return (
      <ErrorState message={errorMessage(purchase.error)} onRetry={() => void purchase.refetch()} />
    );
  }

  const current = purchase.data.purchase;
  return (
    <PurchaseReceipt purchase={current} title={TITLES[current.status]}>
      <title>{TITLES[current.status]}</title>
      <Result status={current.status} coins={current.coins} gaveUp={purchase.gaveUp} />
      {(current.status !== 'PENDING' || purchase.gaveUp) && (
        <AfterPaymentLinks paid={current.status === 'PAID'} />
      )}
    </PurchaseReceipt>
  );
}

function Result({
  status,
  coins,
  gaveUp,
}: {
  status: CoinPurchaseStatus;
  coins: number;
  gaveUp: boolean;
}) {
  switch (status) {
    case 'PAID':
      return <Notice tone="success">Se acreditaron {formatCoins(coins)} en tu billetera.</Notice>;
    case 'FAILED':
      return (
        <Notice tone="error">
          No se te cobró nada. Podés intentarlo de nuevo desde la billetera.
        </Notice>
      );
    case 'REFUNDED':
      return <Notice tone="info">Este pago fue devuelto y sus coins se descontaron.</Notice>;
    case 'PENDING':
      return gaveUp ? (
        <Notice tone="info">
          Todavía no recibimos la confirmación. Si pagaste, las coins se acreditan solas en cuanto
          llegue (algunos medios de pago tardan). Podés cerrar esta página.
        </Notice>
      ) : (
        <p role="status" className="flex items-center gap-3 font-semibold text-ink-soft">
          <Spinner className="size-5" /> Esperando la confirmación de la pasarela…
        </p>
      );
  }
}
