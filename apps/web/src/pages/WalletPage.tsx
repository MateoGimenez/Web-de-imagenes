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
      <section className="relative isolate overflow-hidden border-b border-rule bg-wall">
        <Container className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6 pt-14 pb-10 sm:pt-20">
          <h1 className="text-[clamp(2.25rem,5.5vw,4rem)] display">Billetera</h1>
          {/* El saldo como la cifra de una cartela: grande, grafito, con su unidad al lado. */}
          <div className="border-l border-line pl-6">
            <p className="label-caps text-ink-muted">Tu saldo</p>
            <p className="mt-2 flex items-baseline gap-2.5">
              {wallet.data ? (
                <CountUp
                  id="saldo"
                  value={wallet.data.wallet.balanceCoins}
                  format={(n) => amount.format(n)}
                  className="text-[clamp(3.25rem,9vw,5.5rem)] numeral"
                />
              ) : (
                <span className="text-[clamp(3.25rem,9vw,5.5rem)] numeral">—</span>
              )}
              <span className="text-xl font-semibold text-ink-soft">
                {wallet.data?.wallet.balanceCoins === 1 ? 'coin' : 'coins'}
              </span>
            </p>
          </div>
        </Container>
      </section>
      <Container className="mt-10 space-y-16">
        {wallet.isError && (
          <ErrorState message={errorMessage(wallet.error)} onRetry={() => void wallet.refetch()} />
        )}
        <section className="space-y-6">
          <SectionHeading aside="Las coins se acreditan cuando se confirma el pago.">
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
      {/* Lista de precios impresa, como la de una muestra: una fila por paquete. */}
      <ul className="border-t border-ink">
        {items.map((pack) => (
          <li
            key={pack.id}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-3 border-b border-line py-5 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto_auto]"
          >
            <p className="font-semibold">{pack.name}</p>
            <p className="flex items-baseline gap-2 max-sm:order-first max-sm:col-span-2">
              <span className="text-4xl numeral">{amountOf(pack.coins)}</span>
              <span className="text-ink-soft">{pack.coins === 1 ? 'coin' : 'coins'}</span>
            </p>
            <p className="text-lg font-semibold tabular-nums sm:text-right">
              {formatMoney(pack.priceCents, pack.currency)}
            </p>
            <Button
              pending={purchase.isPending && purchase.variables === pack.id}
              disabled={purchase.isPending}
              onClick={() => {
                clearReturnTo();
                purchase.mutate(pack.id);
              }}
              aria-label={`Comprar ${formatCoins(pack.coins)} por ${formatMoney(pack.priceCents, pack.currency)}`}
              className="max-sm:col-span-2 max-sm:w-full"
            >
              Comprar
            </Button>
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
          <tr className="border-b border-ink label-caps text-ink-muted">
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
        className={`text-right text-xl numeral sm:py-3 sm:pr-4 ${positive ? 'text-ok' : 'text-ink'}`}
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
