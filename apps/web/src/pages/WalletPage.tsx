import type { CoinTransaction } from '@app/shared';
import { CountUp } from '../components/motion/CountUp';
import { Button } from '../components/ui/Button';
import { Container, SectionHeading } from '../components/ui/Layout';
import { Notice } from '../components/ui/Notice';
import { EmptyState, ErrorState, Loading } from '../components/ui/States';
import { useMe, useResendVerification } from '../features/auth/use-auth';
import {
  formatCoins,
  formatMoney,
  formatMovement,
  transactionLabel,
} from '../features/wallet/format';
import {
  useCoinPackages,
  useStartPurchase,
  useTransactions,
  useWallet,
} from '../features/wallet/use-wallet';
import { errorMessage } from '../lib/api-client';
import { clearReturnTo } from '../lib/return-to';

const dateTime = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' });

/** Billetera: saldo, compra de coins e historial de movimientos. */
export function WalletPage() {
  const wallet = useWallet();
  const me = useMe();
  const verified = me.data?.user?.emailVerified ?? false;
  const amount = new Intl.NumberFormat('es-AR');

  return (
    <>
      <title>Billetera</title>
      <section className="relative isolate overflow-hidden border-b border-rule bg-aurora">
        <div aria-hidden className="absolute inset-0 -z-10 bg-tech-grid" />
        <Container className="flex flex-wrap items-end justify-between gap-6 pt-14 pb-10 sm:pt-20">
          <h1 className="text-[clamp(2.4rem,7vw,4.75rem)] display">Billetera</h1>
          <p className="flex items-baseline gap-3">
            <span className="font-semibold text-ink-soft">Tu saldo</span>
            {wallet.data ? (
              <CountUp
                id="saldo"
                value={wallet.data.wallet.balanceCoins}
                format={(n) => amount.format(n)}
                className="text-[clamp(3.5rem,10vw,6.5rem)] numeral text-neon"
              />
            ) : (
              <span className="text-[clamp(3.5rem,10vw,6.5rem)] numeral text-neon">—</span>
            )}
            <span className="text-xl numeral text-ink-soft uppercase">
              {wallet.data?.wallet.balanceCoins === 1 ? 'coin' : 'coins'}
            </span>
          </p>
        </Container>
      </section>
      <Container className="mt-10 space-y-16">
        {wallet.isError && (
          <ErrorState message={errorMessage(wallet.error)} onRetry={() => void wallet.refetch()} />
        )}
        <section className="space-y-6">
          <SectionHeading aside="Pagás en la pasarela; las coins se acreditan cuando se confirma el pago.">
            Cargar coins
          </SectionHeading>
          {verified ? <Packages /> : <VerifyFirst />}
        </section>
        <section className="space-y-4">
          <SectionHeading>Movimientos</SectionHeading>
          <History />
        </section>
      </Container>
    </>
  );
}

function VerifyFirst() {
  const resend = useResendVerification();
  return (
    <div className="space-y-3">
      <Notice tone="info">Confirmá tu email para poder comprar coins.</Notice>
      {resend.isSuccess && <Notice tone="success">{resend.data.message}</Notice>}
      {resend.isError && <Notice tone="error">{errorMessage(resend.error)}</Notice>}
      <Button
        variant="outline"
        pending={resend.isPending}
        onClick={() => {
          resend.mutate();
        }}
      >
        Reenviar email de confirmación
      </Button>
    </div>
  );
}

function Packages() {
  const packages = useCoinPackages();
  const purchase = useStartPurchase();

  if (packages.isPending) return <Loading label="Cargando paquetes…" />;
  if (packages.isError) {
    return (
      <ErrorState message={errorMessage(packages.error)} onRetry={() => void packages.refetch()} />
    );
  }
  const items = [...packages.data.items].sort((a, b) => a.coins - b.coins);
  if (items.length === 0) {
    return (
      <EmptyState title="Sin paquetes">Por ahora no hay paquetes de coins a la venta.</EmptyState>
    );
  }

  return (
    <>
      {purchase.isError && <Notice tone="error">{errorMessage(purchase.error)}</Notice>}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((pack) => (
          <li key={pack.id}>
            <div className="flex h-full flex-col bg-ticket px-7 pt-5 pb-6 text-night ticket-notch [--notch:14px]">
              <p className="text-6xl numeral">{amountOf(pack.coins)}</p>
              <p className="text-xl numeral uppercase">{pack.coins === 1 ? 'coin' : 'coins'}</p>
              <div className="mt-6 flex items-center justify-between gap-3 border-t border-dashed border-night/30 pt-4">
                <span className="text-lg font-bold tabular-nums">
                  {formatMoney(pack.priceCents, pack.currency)}
                </span>
                <Button
                  variant="ink"
                  className="bg-night! text-ink! hover:bg-club!"
                  pending={purchase.isPending && purchase.variables === pack.id}
                  disabled={purchase.isPending}
                  onClick={() => {
                    clearReturnTo();
                    purchase.mutate(pack.id);
                  }}
                  aria-label={`Comprar ${formatCoins(pack.coins)} por ${formatMoney(pack.priceCents, pack.currency)}`}
                >
                  Comprar
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function amountOf(coins: number) {
  return new Intl.NumberFormat('es-AR').format(coins);
}

function History() {
  const history = useTransactions();
  if (history.isPending) return <Loading label="Cargando movimientos…" />;
  if (history.isError) {
    return (
      <ErrorState message={errorMessage(history.error)} onRetry={() => void history.refetch()} />
    );
  }

  const items = history.data.pages.flatMap((page) => page.items);
  if (items.length === 0) {
    return (
      <p className="py-6 text-ink-soft">
        Todavía no hay movimientos. Acá vas a ver tus compras de coins, desbloqueos y ventas.
      </p>
    );
  }

  return (
    <div>
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">
          Movimientos de tu billetera, del más nuevo al más viejo
        </caption>
        <thead className="hidden sm:table-header-group">
          <tr className="border-b border-line label-caps text-ink-soft">
            <th scope="col" className="py-2 pr-4 font-semibold">
              Fecha
            </th>
            <th scope="col" className="py-2 pr-4 font-semibold">
              Concepto
            </th>
            <th scope="col" className="py-2 pr-4 text-right font-semibold">
              Movimiento
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              Saldo
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((tx) => (
            <HistoryRow key={tx.id} tx={tx} />
          ))}
        </tbody>
      </table>
      {history.hasNextPage && (
        <div className="flex justify-center pt-6">
          <Button
            variant="outline"
            pending={history.isFetchingNextPage}
            onClick={() => void history.fetchNextPage()}
          >
            Ver más movimientos
          </Button>
        </div>
      )}
    </div>
  );
}

function HistoryRow({ tx }: { tx: CoinTransaction }) {
  const positive = tx.amount > 0;
  return (
    <tr className="grid grid-cols-[1fr_auto] border-b border-rule py-3 sm:table-row sm:py-0">
      <td className="col-span-2 text-sm text-ink-soft sm:w-40 sm:py-3 sm:pr-4">
        {dateTime.format(new Date(tx.createdAt))}
      </td>
      <td className="font-semibold sm:py-3 sm:pr-4">{transactionLabel(tx)}</td>
      <td
        className={`text-right text-2xl numeral sm:py-3 sm:pr-4 ${positive ? 'text-ok' : 'text-ink'}`}
      >
        {formatMovement(tx.amount)}
      </td>
      <td className="col-span-2 text-sm text-ink-soft tabular-nums sm:py-3 sm:text-right sm:text-base sm:text-ink">
        <span className="sm:hidden">Saldo: </span>
        {formatCoins(tx.balanceAfter)}
      </td>
    </tr>
  );
}
