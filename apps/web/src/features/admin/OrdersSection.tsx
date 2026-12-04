import { type AdminOrder, ORDER_STATUSES, type OrderStatus } from '@app/shared';
import { Search } from 'lucide-react';
import type { SubmitEvent } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { SelectField, TextField } from '../../components/ui/Field';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { errorMessage } from '../../lib/api-client';
import { formatPrice } from '../../lib/money';
import { Chip, FilterBar, LoadMore, SheetSkeleton } from './AdminKit';
import { formatDateTime, ORDER_STATUS } from './labels';
import { useAdminOrders } from './use-admin';

type StatusFilter = OrderStatus | 'ALL';

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'Todos' },
  ...ORDER_STATUSES.map((status) => ({ value: status, label: ORDER_STATUS[status].label })),
] as const satisfies readonly { value: StatusFilter; label: string }[];

const count = new Intl.NumberFormat('es-AR');

/**
 * Pedidos de fotos de todos los compradores: qué se cobró, con qué descuento y en qué estado
 * quedó el pago. Los filtros viven en la URL (`?estado=PAID&comprador=ana`), así se comparten.
 */
export function OrdersSection() {
  const [searchParams, setSearchParams] = useSearchParams();
  const status: StatusFilter =
    STATUS_OPTIONS.find((o) => o.value === searchParams.get('estado'))?.value ?? 'ALL';
  const q = searchParams.get('comprador') ?? '';
  const orders = useAdminOrders({
    status: status === 'ALL' ? undefined : status,
    q: q || undefined,
  });
  const items = orders.data?.pages.flatMap((page) => page.items) ?? [];

  function setParam(key: string, value: string) {
    setSearchParams(
      (params) => {
        if (value) params.set(key, value);
        else params.delete(key);
        return params;
      },
      { replace: true },
    );
  }

  function onSearch(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('q');
    setParam('comprador', typeof value === 'string' ? value.trim() : '');
  }

  return (
    <section aria-labelledby="pedidos" className="space-y-5">
      <h2 id="pedidos" className="sr-only">
        Pedidos
      </h2>
      <FilterBar>
        <form onSubmit={onSearch} role="search" className="flex items-end gap-2">
          <TextField
            name="q"
            type="search"
            label="Comprador"
            placeholder="Email"
            defaultValue={q}
            key={q}
            className="w-64 max-w-[calc(100vw-7rem)]"
          />
          <Button type="submit" variant="ink" icon={<Search aria-hidden className="size-4" />}>
            <span className="sr-only sm:not-sr-only">Buscar</span>
          </Button>
        </form>
        <SelectField
          name="order-status"
          label="Estado"
          value={status}
          options={STATUS_OPTIONS}
          onChange={(next) => {
            setParam('estado', next === 'ALL' ? '' : next);
          }}
        />
      </FilterBar>
      {status !== 'ALL' && <p className="text-sm text-ink-soft">{ORDER_STATUS[status].help}</p>}

      {orders.isPending ? (
        <SheetSkeleton />
      ) : orders.isError ? (
        <ErrorState message={errorMessage(orders.error)} onRetry={() => void orders.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title="No hay pedidos">
          {q || status !== 'ALL'
            ? 'Probá con otro filtro o búsqueda.'
            : 'Cuando alguien pague su carrito, el pedido aparece acá.'}
        </EmptyState>
      ) : (
        <>
          <ul className="border-t border-line" aria-busy={orders.isPlaceholderData}>
            {items.map((order) => (
              <OrderRow key={order.id} order={order} />
            ))}
          </ul>
          <LoadMore
            hasMore={orders.hasNextPage}
            pending={orders.isFetchingNextPage}
            onClick={() => void orders.fetchNextPage()}
          />
        </>
      )}
      <p className="text-sm text-ink-soft">
        Los pedidos se actualizan solos cuando Mercado Pago avisa del pago. Las devoluciones y los
        contracargos se hacen desde tu cuenta de Mercado Pago: al registrarse, el pedido pasa a
        “Devuelto” y las fotos se quitan de la cuenta del comprador.
      </p>
    </section>
  );
}

function OrderRow({ order }: { order: AdminOrder }) {
  const [, setSearchParams] = useSearchParams();
  const money = (cents: number) => formatPrice(cents, order.currency);

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 border-b border-rule py-3 sm:grid-cols-[9rem_minmax(0,1fr)_auto] sm:items-center">
      <span className="text-sm text-ink-soft tabular-nums max-sm:col-span-2">
        {formatDateTime(order.createdAt)}
      </span>
      <span className="min-w-0 space-y-1">
        <button
          type="button"
          onClick={() => {
            setSearchParams({ seccion: 'usuarios', usuario: order.user.id });
          }}
          className="block max-w-full truncate text-left font-semibold underline-offset-4 hover:underline"
        >
          {order.user.email}
        </button>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
          <Chip {...ORDER_STATUS[order.status]} />
          <span className="tabular-nums">
            {count.format(order.itemCount)} {order.itemCount === 1 ? 'foto' : 'fotos'}
          </span>
          <span>
            {order.provider === 'mercadopago' ? 'Mercado Pago' : order.provider}
            {order.providerPaymentId && (
              <code className="ml-1 text-xs break-all">{order.providerPaymentId}</code>
            )}
          </span>
          {order.status === 'PAID' && order.paidAt && (
            <span>Pagado {formatDateTime(order.paidAt)}</span>
          )}
          {order.status === 'REFUNDED' && order.refundedAt && (
            <span>Devuelto {formatDateTime(order.refundedAt)}</span>
          )}
        </span>
      </span>
      <span className="text-right">
        <span
          className={`block font-semibold tabular-nums ${order.status === 'PAID' ? '' : 'text-ink-soft'} ${order.status === 'REFUNDED' || order.status === 'FAILED' ? 'line-through' : ''}`}
        >
          {money(order.totalCents)}
        </span>
        {order.discountCents > 0 && (
          <span className="block text-xs text-ink-soft tabular-nums">
            {money(order.subtotalCents)} − {money(order.discountCents)}
          </span>
        )}
      </span>
    </li>
  );
}
