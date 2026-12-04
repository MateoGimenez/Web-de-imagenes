import type { CoinPurchase } from '@app/shared';
import type { ReactNode } from 'react';
import { ButtonLink } from '../../components/ui/Button';
import { Container } from '../../components/ui/Layout';
import { clearReturnTo, peekReturnTo } from '../../lib/return-to';
import { formatMoney } from '../wallet/format';

/** Comprobante de una compra de coins: la "entrada" grande con el paquete y el monto. */
export function PurchaseReceipt({
  purchase,
  title,
  children,
}: {
  purchase: Pick<CoinPurchase, 'coins' | 'priceCents' | 'currency'>;
  title: string;
  children: ReactNode;
}) {
  return (
    <Container className="py-12 sm:py-16">
      <div className="mx-auto max-w-lg">
        <h1 className="text-5xl display sm:text-6xl">{title}</h1>
        <div className="mt-6 bg-ticket px-8 pt-6 pb-7 text-night ticket-notch [--notch:16px]">
          <p className="text-7xl numeral">
            {new Intl.NumberFormat('es-AR').format(purchase.coins)}
          </p>
          <p className="text-2xl numeral uppercase">{purchase.coins === 1 ? 'coin' : 'coins'}</p>
          <p className="mt-5 border-t border-dashed border-night/30 pt-4 text-xl font-bold tabular-nums">
            {formatMoney(purchase.priceCents, purchase.currency)}
          </p>
        </div>
        <div className="mt-6 space-y-5">{children}</div>
      </div>
    </Container>
  );
}

/** Después del pago: volver a la foto que se quería desbloquear (si había una) o a la billetera. */
export function AfterPaymentLinks({ paid }: { paid: boolean }) {
  const returnTo = peekReturnTo();
  return (
    <div className="flex flex-wrap gap-3">
      {returnTo && (
        <ButtonLink
          to={returnTo}
          variant={paid ? 'primary' : 'outline'}
          onClick={() => {
            clearReturnTo();
          }}
        >
          {paid ? 'Volver a la foto y desbloquearla' : 'Volver a la foto'}
        </ButtonLink>
      )}
      <ButtonLink to="/billetera" variant={returnTo && paid ? 'ghost' : 'outline'}>
        Ir a la billetera
      </ButtonLink>
    </div>
  );
}
