import type { AdminAction } from '@app/shared';
import { ErrorState } from '../../components/ui/States';
import { errorMessage } from '../../lib/api-client';
import { LoadMore, SheetSkeleton } from './AdminKit';
import { actionLabel, formatDateTime } from './labels';
import { useAdminActionLog } from './use-admin';

const TARGET_LABELS: Record<string, string> = {
  image: 'Foto',
  report: 'Denuncia',
  creator: 'Fotógrafo',
  user: 'Usuario',
  package: 'Paquete',
};

/** Registro de todo lo que hizo el equipo (no se puede editar ni borrar). */
export function ActionsSection() {
  const actions = useAdminActionLog();
  return (
    <section aria-labelledby="registro" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="registro" className="text-xl font-bold">
          Registro de acciones
        </h2>
        <p className="text-sm text-ink-soft">
          Todo lo que hizo el equipo, lo más nuevo primero. Nadie puede editarlo ni borrarlo.
        </p>
      </div>
      {actions.isError ? (
        <ErrorState message={errorMessage(actions.error)} onRetry={() => void actions.refetch()} />
      ) : (
        <>
          <ActionList
            items={actions.data?.pages.flatMap((page) => page.items)}
            empty="Todavía no hay acciones registradas."
          />
          <LoadMore
            hasMore={actions.hasNextPage}
            pending={actions.isFetchingNextPage}
            onClick={() => void actions.fetchNextPage()}
          />
        </>
      )}
    </section>
  );
}

/** Planilla de acciones. `items` undefined = cargando. */
export function ActionList({ items, empty }: { items: AdminAction[] | undefined; empty: string }) {
  if (!items) return <SheetSkeleton rows={3} />;
  if (items.length === 0) return <p className="text-ink-soft">{empty}</p>;
  return (
    <ul className="border-t-[3px] border-ink">
      {items.map((action) => (
        <li
          key={action.id}
          className="grid gap-x-6 gap-y-1 border-b-2 border-rule py-3 sm:grid-cols-[10rem_minmax(0,1fr)]"
        >
          <span className="text-sm text-ink-soft tabular-nums">
            {formatDateTime(action.createdAt)}
          </span>
          <span className="min-w-0 space-y-0.5">
            <span className="block font-bold">{actionLabel(action.action)}</span>
            <span className="block text-sm text-ink-soft">
              {TARGET_LABELS[action.targetType] ?? action.targetType}{' '}
              <code className="text-xs">{action.targetId.slice(0, 8)}</code>
              {' · '}
              {action.adminEmail}
            </span>
            {action.note && (
              <span className="block max-w-prose text-sm break-words whitespace-pre-line">
                {action.note}
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
