import type { CoinPurchase } from '@app/shared';
import type { ReactNode } from 'react';
import { ButtonLink } from '../../components/ui/Button';
import { Container } from '../../components/ui/Layout';
import { clearReturnTo, peekReturnTo } from '../../lib/return-to';
import { formatMoney } from '../wallet/format';

const amount = new Intl.NumberFormat('es-AR');

/**
 * Comprobante de una compra de coins: una hoja blanca impresa, con filete fino y la sombra
 * suave de un papel apoyado sobre la pared. Arriba el paquete y el total; abajo, lo que hay
 * que hacer (instrucciones, estado, enlaces).
 */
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
      <div className="mx-auto max-w-xl">
        <h1 className="text-[clamp(2.25rem,5vw,3.25rem)] display">{title}</h1>
        <article className="mt-8 border border-line bg-paper-raised shadow-[0_22px_44px_-28px_oklch(0_0_0/0.4)]">
          <dl className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-6 gap-y-1 border-b border-rule px-6 pt-6 pb-5 sm:px-8">
            <dt className="label-caps text-ink-muted">Carga de coins</dt>
            <dt className="text-right label-caps text-ink-muted">Total</dt>
            <dd className="flex items-baseline gap-2">
              <span className="text-[clamp(3rem,9vw,4.25rem)] numeral">
                {amount.format(purchase.coins)}
              </span>
              <span className="text-lg font-semibold text-ink-soft">
                {purchase.coins === 1 ? 'coin' : 'coins'}
              </span>
            </dd>
            <dd className="text-right text-[clamp(1.5rem,4vw,2rem)] numeral">
              {formatMoney(purchase.priceCents, purchase.currency)}
            </dd>
          </dl>
          <div className="space-y-6 px-6 py-6 sm:px-8 sm:py-7">{children}</div>
        </article>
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
