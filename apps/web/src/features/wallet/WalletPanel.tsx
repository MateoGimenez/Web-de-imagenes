import { Alert } from '../../components/form';
import { errorMessage } from '../../lib/api-client';
import { formatCoins, formatMoney, formatMovement, transactionLabel } from './format';
import { useCoinPackages, useStartPurchase, useTransactions, useWallet } from './use-wallet';

/** Saldo, compra de coins e historial. Diseño definitivo: etapa 6. */
export function WalletPanel({ canBuy }: { canBuy: boolean }) {
  const wallet = useWallet();
  return (
    <section className="space-y-4 rounded-2xl bg-white p-6 shadow-sm">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-semibold">Mis coins</h2>
        <p className="text-2xl font-semibold tabular-nums">
          {wallet.data ? formatCoins(wallet.data.wallet.balanceCoins) : '…'}
        </p>
      </div>
      {wallet.isError && <Alert tone="error">{errorMessage(wallet.error)}</Alert>}
      {canBuy ? (
        <BuyCoins />
      ) : (
        <p className="text-sm text-neutral-500">Confirmá tu email para comprar coins.</p>
      )}
      <History />
    </section>
  );
}

function BuyCoins() {
  const packages = useCoinPackages();
  const purchase = useStartPurchase();

  if (packages.isPending) return <p className="text-neutral-500">Cargando paquetes…</p>;
  if (packages.isError) return <Alert tone="error">{errorMessage(packages.error)}</Alert>;
  if (packages.data.items.length === 0) {
    return <p className="text-sm text-neutral-500">Todavía no hay paquetes de coins a la venta.</p>;
  }

  return (
    <div className="space-y-2">
      <h3 className="font-medium">Comprar coins</h3>
      {purchase.isError && <Alert tone="error">{errorMessage(purchase.error)}</Alert>}
      <ul className="grid gap-2 sm:grid-cols-3">
        {packages.data.items.map((pack) => (
          <li key={pack.id}>
            <button
              type="button"
              disabled={purchase.isPending}
              onClick={() => {
                purchase.mutate(pack.id);
              }}
              className="w-full rounded-xl border border-neutral-300 p-3 text-left hover:border-neutral-900 disabled:opacity-60"
            >
              <span className="block font-semibold">{formatCoins(pack.coins)}</span>
              <span className="text-sm text-neutral-600">
                {formatMoney(pack.priceCents, pack.currency)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function History() {
  const history = useTransactions();
  if (history.isPending) return null;
  if (history.isError) return <Alert tone="error">{errorMessage(history.error)}</Alert>;

  const items = history.data.pages.flatMap((page) => page.items);
  if (items.length === 0) return <p className="text-sm text-neutral-500">Sin movimientos.</p>;

  return (
    <div className="space-y-2">
      <h3 className="font-medium">Movimientos</h3>
      <ul className="divide-y divide-neutral-100 text-sm">
        {items.map((tx) => (
          <li key={tx.id} className="flex justify-between gap-4 py-2">
            <span>
              {transactionLabel(tx)}
              <span className="block text-neutral-500">
                {new Date(tx.createdAt).toLocaleString('es-AR')}
              </span>
            </span>
            <span
              className={`shrink-0 tabular-nums ${tx.amount > 0 ? 'text-emerald-700' : 'text-neutral-700'}`}
            >
              {formatMovement(tx.amount)}
            </span>
          </li>
        ))}
      </ul>
      {history.hasNextPage && (
        <button
          type="button"
          onClick={() => void history.fetchNextPage()}
          disabled={history.isFetchingNextPage}
          className="text-sm underline disabled:opacity-60"
        >
          {history.isFetchingNextPage ? 'Cargando…' : 'Ver más'}
        </button>
      )}
    </div>
  );
}
