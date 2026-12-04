import type { AdminUser } from '@app/shared';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/ui/Button';
import { ErrorState, Loading } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { errorMessage } from '../../lib/api-client';
import { Chip, LoadMore, NoteDialog } from './AdminKit';
import { ActionList } from './ActionsSection';
import { formatDateTime, ROLE_LABELS } from './labels';
import { useAdminActions, useAdminUser, useSetCreatorActive } from './use-admin';

const count = new Intl.NumberFormat('es-AR');

/** Ficha de un usuario: lo que compró, sus pedidos, el estado de fotógrafo y el historial. */
export function UserDetail({ userId, onBack }: { userId: string; onBack: () => void }) {
  const query = useAdminUser(userId);

  const back = (
    <Button
      variant="ghost"
      size="sm"
      onClick={onBack}
      icon={<ArrowLeft aria-hidden className="size-4" />}
    >
      Volver a la búsqueda
    </Button>
  );

  if (query.isPending) return <Loading label="Cargando usuario…" />;
  if (query.isError) {
    return (
      <div className="space-y-4">
        {back}
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      </div>
    );
  }
  const user = query.data.user;

  return (
    <div className="space-y-10">
      <div className="space-y-3">
        {back}
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-b border-line pb-4">
          <div className="min-w-0 space-y-1">
            <h2 className="text-[1.35rem] display break-all">{user.email}</h2>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
              <span>{ROLE_LABELS[user.role]}</span>
              <span>{user.emailVerified ? 'Email verificado' : 'Email sin verificar'}</span>
              <span>Alta {formatDateTime(user.createdAt)}</span>
            </p>
          </div>
          <dl className="flex gap-8">
            <div>
              <dt className="text-sm font-semibold text-ink-soft">Fotos compradas</dt>
              <dd className="text-5xl numeral tabular-nums">{count.format(user.unlockCount)}</dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-ink-soft">Pedidos pagados</dt>
              <dd className="text-5xl numeral tabular-nums">{count.format(user.orderCount)}</dd>
            </div>
          </dl>
        </div>
        <Link
          to={`?seccion=pedidos&comprador=${encodeURIComponent(user.email)}`}
          className="inline-block text-sm font-semibold underline underline-offset-4"
        >
          Ver todos sus pedidos
        </Link>
      </div>

      {user.creator && <CreatorStatus creator={user.creator} />}

      <UserActions userId={user.id} creatorId={user.creator?.id} />
    </div>
  );
}

function CreatorStatus({ creator }: { creator: NonNullable<AdminUser['creator']> }) {
  const setActive = useSetCreatorActive();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const suspend = creator.isActive;

  return (
    <section aria-labelledby="fotografo" className="space-y-4">
      <h3 id="fotografo" className="text-[1.35rem] display">
        Perfil de fotógrafo
      </h3>
      <div className="space-y-3 border-y border-line py-4">
        <p className="flex flex-wrap items-center gap-3">
          <Link to={`/c/${creator.handle}`} className="font-bold underline">
            @{creator.handle}
          </Link>
          <span className="text-ink-soft">{creator.displayName}</span>
          {creator.isActive ? (
            <Chip label="Activo" className="bg-ok-soft text-ok" />
          ) : (
            <Chip label="Suspendido" className="bg-danger-soft text-danger" />
          )}
        </p>
        <p className="text-sm text-ink-soft">
          {suspend
            ? 'Si lo suspendés, su perfil y sus fotos dejan de verse. No puede subir ni vender.'
            : 'Está suspendido: su perfil y sus fotos no se ven.'}
        </p>
        <Button
          variant={suspend ? 'danger' : 'outline'}
          size="sm"
          onClick={() => {
            setOpen(true);
          }}
        >
          {suspend ? 'Suspender fotógrafo' : 'Reactivar fotógrafo'}
        </Button>
      </div>
      <NoteDialog
        open={open}
        title={suspend ? '¿Suspender al fotógrafo?' : '¿Reactivar al fotógrafo?'}
        confirmLabel={suspend ? 'Suspender' : 'Reactivar'}
        danger={suspend}
        pending={setActive.isPending}
        error={setActive.error}
        onClose={() => {
          setActive.reset();
          setOpen(false);
        }}
        onConfirm={(note) => {
          setActive.mutate(
            { creatorId: creator.id, input: { isActive: !suspend, note } },
            {
              onSuccess: () => {
                toast({
                  tone: 'info',
                  message: suspend
                    ? `Suspendiste a @${creator.handle}.`
                    : `@${creator.handle} vuelve a estar activo.`,
                });
                setOpen(false);
              },
            },
          );
        }}
      >
        <p>
          {suspend
            ? `El perfil de @${creator.handle} y todas sus fotos dejan de verse, también para quienes ya las compraron.`
            : `El perfil de @${creator.handle} y sus fotos publicadas vuelven a verse.`}
        </p>
      </NoteDialog>
    </section>
  );
}

/** Lo que hizo el equipo sobre la cuenta y sobre su perfil de fotógrafo. */
function UserActions({ userId, creatorId }: { userId: string; creatorId: string | undefined }) {
  const actions = useAdminActions(creatorId ? [userId, creatorId] : [userId]);
  return (
    <section aria-labelledby="historial" className="space-y-3">
      <h3 id="historial" className="text-[1.35rem] display">
        Acciones del equipo sobre esta cuenta
      </h3>
      {actions.isError ? (
        <ErrorState message={errorMessage(actions.error)} onRetry={() => void actions.refetch()} />
      ) : (
        <>
          <ActionList
            items={actions.data?.pages.flatMap((page) => page.items)}
            empty="Ninguna todavía."
          />
          <LoadMore
            hasMore={actions.hasNextPage}
            pending={actions.isFetchingNextPage}
            onClick={() => void actions.fetchNextPage()}
            what="acciones"
          />
        </>
      )}
    </section>
  );
}
