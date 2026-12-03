import type { AdminPurchase, CoinPurchaseStatus, PurchaseReview } from '@app/shared';
import { Search } from 'lucide-react';
import { type SubmitEvent, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { SelectField, TextField } from '../../components/ui/Field';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { errorMessage } from '../../lib/api-client';
import { formatCoins, formatMoney } from '../wallet/format';
import type { PurchaseFilters } from './admin-api';
import { Chip, FilterBar, LoadMore, SheetSkeleton } from './AdminKit';
import { formatDateTime, PURCHASE_STATUS } from './labels';
import { useAdminPurchases } from './use-admin';

type StatusFilter = CoinPurchaseStatus | PurchaseReview | 'ALL';

const REVIEWS: readonly PurchaseReview[] = ['unrecovered', 'partial_refund', 'dispute_won'];
const isReview = (value: StatusFilter): value is PurchaseReview =>
  REVIEWS.includes(value as PurchaseReview);

/** Cómo se ve cada caso "para revisar" en la URL (`?revisar=…`). */
const REVIEW_SLUGS: Record<PurchaseReview, string> = {
  unrecovered: 'sin-recuperar',
  partial_refund: 'devolucion-parcial',
  dispute_won: 'contracargo-ganado',
};

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'Todas' },
  { value: 'PAID', label: 'Acreditadas' },
  { value: 'PENDING', label: 'Pendientes' },
  { value: 'FAILED', label: 'Fallidas' },
  { value: 'REFUNDED', label: 'Devueltas' },
  { value: 'unrecovered', label: 'Para revisar: coins sin recuperar' },
  { value: 'partial_refund', label: 'Para revisar: devolución parcial' },
  { value: 'dispute_won', label: 'Para revisar: contracargo ganado' },
] as const satisfies readonly { value: StatusFilter; label: string }[];

const EMPTY_MESSAGES: Partial<Record<StatusFilter, string>> = {
  unrecovered: 'Todas las devoluciones se pudieron cobrar de la billetera.',
  partial_refund: 'No hay devoluciones parciales.',
  dispute_won: 'No hay contracargos ganados.',
};

function toFilters(status: StatusFilter, q: string): PurchaseFilters {
  return {
    q: q || undefined,
    ...(isReview(status) ? { review: status } : status !== 'ALL' && { status }),
  };
}

function statusFromParams(params: URLSearchParams): StatusFilter {
  const review = REVIEWS.find((r) => REVIEW_SLUGS[r] === params.get('revisar'));
  if (review) return review;
  return STATUS_OPTIONS.find((o) => o.value === params.get('estado'))?.value ?? 'ALL';
}

/** Compras de coins de todos los usuarios, con devoluciones y contracargos. */
export function PurchasesSection() {
  const [searchParams, setSearchParams] = useSearchParams();
  const status = statusFromParams(searchParams);
  const [q, setQ] = useState('');
  const purchases = useAdminPurchases(toFilters(status, q));
  const items = purchases.data?.pages.flatMap((page) => page.items) ?? [];

  function setStatus(next: StatusFilter) {
    setSearchParams(
      (params) => {
        params.delete('estado');
        params.delete('revisar');
        if (isReview(next)) params.set('revisar', REVIEW_SLUGS[next]);
        else if (next !== 'ALL') params.set('estado', next);
        return params;
      },
      { replace: true },
    );
  }

  function onSearch(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('q');
    setQ(typeof value === 'string' ? value.trim() : '');
  }

  return (
    <section aria-labelledby="compras" className="space-y-5">
      <h2 id="compras" className="sr-only">
        Compras de coins
      </h2>
      <FilterBar>
        <form onSubmit={onSearch} role="search" className="flex items-end gap-2">
          <TextField
            name="q"
            type="search"
            label="Comprador"
            placeholder="Email"
            defaultValue={q}
            className="w-64 max-w-[calc(100vw-7rem)]"
          />
          <Button type="submit" variant="ink" icon={<Search aria-hidden className="size-4" />}>
            <span className="sr-only sm:not-sr-only">Buscar</span>
          </Button>
        </form>
        <SelectField
          name="purchase-status"
          label="Estado"
          value={status}
          options={STATUS_OPTIONS}
          onChange={setStatus}
        />
      </FilterBar>

      {purchases.isPending ? (
        <SheetSkeleton />
      ) : purchases.isError ? (
        <ErrorState
          message={errorMessage(purchases.error)}
          onRetry={() => void purchases.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState title="No hay compras">
          {EMPTY_MESSAGES[status] ?? 'Probá con otro filtro o búsqueda.'}
        </EmptyState>
      ) : (
        <>
          <ul className="border-t-[3px] border-ink" aria-busy={purchases.isPlaceholderData}>
            {items.map((purchase) => (
              <PurchaseRow key={purchase.id} purchase={purchase} />
            ))}
          </ul>
          <LoadMore
            hasMore={purchases.hasNextPage}
            pending={purchases.isFetchingNextPage}
            onClick={() => void purchases.fetchNextPage()}
          />
        </>
      )}
      <p className="text-sm text-ink-soft">
        Las compras solo se acreditan cuando la pasarela confirma el pago. “Sin recuperar”: coins de
        una devolución o contracargo que el usuario ya había gastado. Una devolución parcial no
        quita coins, y si se gana un contracargo las coins no vuelven solas: en los dos casos se
        corrige con un ajuste desde la ficha del usuario.
      </p>
    </section>
  );
}

function PurchaseRow({ purchase }: { purchase: AdminPurchase }) {
  const [, setSearchParams] = useSearchParams();
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 border-b-2 border-rule py-3 sm:grid-cols-[9rem_minmax(0,1fr)_auto] sm:items-center">
      <span className="text-sm text-ink-soft tabular-nums max-sm:col-span-2">
        {formatDateTime(purchase.createdAt)}
      </span>
      <span className="min-w-0 space-y-1">
        <button
          type="button"
          onClick={() => {
            setSearchParams({ seccion: 'usuarios', usuario: purchase.user.id });
          }}
          className="block max-w-full truncate text-left font-bold underline-offset-2 hover:underline"
        >
          {purchase.user.email}
        </button>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
          <Chip {...PURCHASE_STATUS[purchase.status]} />
          <span>
            {purchase.provider}
            {purchase.providerPaymentId && (
              <code className="ml-1 text-xs break-all">{purchase.providerPaymentId}</code>
            )}
          </span>
          {purchase.unrecoveredCoins > 0 && (
            <span className="font-semibold text-danger">
              {formatCoins(purchase.unrecoveredCoins)} sin recuperar
            </span>
          )}
          {purchase.status === 'PAID' && purchase.refundedCents > 0 && (
            <span className="font-semibold text-danger">
              Devolución parcial de {formatMoney(purchase.refundedCents, purchase.currency)}
            </span>
          )}
          {purchase.disputeWonAt && (
            <span className="font-semibold text-ok">
              Contracargo ganado: devolver {formatCoins(purchase.coins - purchase.unrecoveredCoins)}
            </span>
          )}
        </span>
      </span>
      <span className="text-right">
        <span className="block font-bold tabular-nums">{formatCoins(purchase.coins)}</span>
        <span className="text-sm text-ink-soft tabular-nums">
          {formatMoney(purchase.priceCents, purchase.currency)}
        </span>
      </span>
    </li>
  );
}
