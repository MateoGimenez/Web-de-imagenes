import type { AdminUser } from '@app/shared';
import { ArrowLeft } from 'lucide-react';
import { type SubmitEvent, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/ui/Button';
import { Segmented, TextArea, TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { ErrorState, Loading } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { errorMessage } from '../../lib/api-client';
import type { FieldErrors } from '../../lib/forms';
import { formatCoins, formatMovement, transactionLabel } from '../wallet/format';
import { type AdjustmentDirection, buildAdjustment } from './admin-forms';
import { Chip, LoadMore, NoteDialog } from './AdminKit';
import { ActionList } from './ActionsSection';
import { formatDateTime, ROLE_LABELS } from './labels';
import {
  useAdjustCoins,
  useAdminActions,
  useAdminUser,
  useAdminUserTransactions,
  useSetCreatorActive,
} from './use-admin';

/** Ficha de un usuario: saldo, ajuste de coins, estado de fotógrafo y movimientos. */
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
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-b-[3px] border-ink pb-4">
          <div className="min-w-0 space-y-1">
            <h2 className="text-xl font-bold break-all">{user.email}</h2>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
              <span>{ROLE_LABELS[user.role]}</span>
              <span>{user.emailVerified ? 'Email verificado' : 'Email sin verificar'}</span>
              <span>Alta {formatDateTime(user.createdAt)}</span>
              <span className="tabular-nums">
                {user.unlockCount} desbloqueos · {user.purchaseCount} compras
              </span>
            </p>
          </div>
          <p className="flex items-baseline gap-2">
            <span className="text-sm font-semibold text-ink-soft">Saldo</span>
            <span className="text-5xl numeral tabular-nums">{user.balanceCoins}</span>
            <span className="text-lg numeral uppercase">coins</span>
          </p>
        </div>
      </div>

      <div className="grid gap-10 lg:grid-cols-2">
        <AdjustmentForm user={user} />
        {user.creator && <CreatorStatus creator={user.creator} />}
      </div>

      <Transactions userId={user.id} />
      <UserActions userId={user.id} creatorId={user.creator?.id} />
    </div>
  );
}

const DIRECTIONS = [
  { value: 'add', label: 'Sumar' },
  { value: 'remove', label: 'Quitar' },
] as const;

const NOTE_MAX = 500;

/**
 * Ajuste manual de coins. La clave de idempotencia se genera una vez por formulario:
 * si el pedido se manda dos veces (doble clic, reintento), el servidor lo aplica una sola vez.
 */
function AdjustmentForm({ user }: { user: AdminUser }) {
  const adjust = useAdjustCoins(user.id);
  const toast = useToast();
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [direction, setDirection] = useState<AdjustmentDirection>('add');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const amount = new FormData(form).get('amount');
    const result = buildAdjustment({
      direction,
      amount: typeof amount === 'string' ? amount : '',
      note,
      idempotencyKey,
    });
    setErrors(result.ok ? {} : result.errors);
    if (!result.ok) return;
    adjust.mutate(result.data, {
      onSuccess: ({ balanceCoins, alreadyApplied }) => {
        toast({
          message: alreadyApplied
            ? `Ese ajuste ya estaba aplicado. Saldo: ${formatCoins(balanceCoins)}.`
            : `Listo. Nuevo saldo: ${formatCoins(balanceCoins)}.`,
        });
        form.reset();
        setNote('');
        setDirection('add');
        setIdempotencyKey(crypto.randomUUID());
      },
    });
  }

  return (
    <section aria-labelledby="ajuste" className="space-y-4">
      <h3 id="ajuste" className="text-xl font-bold">
        Ajustar coins
      </h3>
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <Segmented
            legend="Operación"
            name="direction"
            value={direction}
            options={DIRECTIONS}
            onChange={setDirection}
          />
          <TextField
            name="amount"
            label="Cantidad de coins"
            inputMode="numeric"
            autoComplete="off"
            className="w-40"
            error={errors.amount}
          />
        </div>
        <TextArea
          name="note"
          label="Motivo"
          hint="Lo ve solo el equipo. Queda en el registro y en el movimiento."
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
          }}
          maxLength={NOTE_MAX}
          count={{ current: note.length, max: NOTE_MAX }}
          error={errors.note}
        />
        {adjust.isError && <Notice tone="error">{errorMessage(adjust.error)}</Notice>}
        <Button type="submit" pending={adjust.isPending} pendingLabel="Aplicando…">
          {direction === 'add' ? 'Sumar coins' : 'Quitar coins'}
        </Button>
      </form>
    </section>
  );
}

function CreatorStatus({ creator }: { creator: NonNullable<AdminUser['creator']> }) {
  const setActive = useSetCreatorActive();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const suspend = creator.isActive;

  return (
    <section aria-labelledby="fotografo" className="space-y-4">
      <h3 id="fotografo" className="text-xl font-bold">
        Perfil de fotógrafo
      </h3>
      <div className="space-y-3 border-y-2 border-ink py-4">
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

function Transactions({ userId }: { userId: string }) {
  const txs = useAdminUserTransactions(userId);
  const items = txs.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <section aria-labelledby="movimientos" className="space-y-3">
      <h3 id="movimientos" className="text-xl font-bold">
        Movimientos
      </h3>
      {txs.isPending ? (
        <Loading label="Cargando movimientos…" />
      ) : txs.isError ? (
        <ErrorState message={errorMessage(txs.error)} onRetry={() => void txs.refetch()} />
      ) : items.length === 0 ? (
        <p className="text-ink-soft">Todavía no tiene movimientos.</p>
      ) : (
        <>
          <ul className="border-t-[3px] border-ink">
            {items.map((tx) => (
              <li
                key={tx.id}
                className="flex items-baseline justify-between gap-4 border-b-2 border-rule py-3"
              >
                <span className="min-w-0">
                  <span className="block font-semibold break-words">{transactionLabel(tx)}</span>
                  <span className="text-sm text-ink-soft tabular-nums">
                    {formatDateTime(tx.createdAt)}
                  </span>
                </span>
                <span
                  className={`shrink-0 font-bold tabular-nums ${tx.amount > 0 ? 'text-ok' : 'text-danger'}`}
                >
                  {formatMovement(tx.amount)}
                </span>
              </li>
            ))}
          </ul>
          <LoadMore
            hasMore={txs.hasNextPage}
            pending={txs.isFetchingNextPage}
            onClick={() => void txs.fetchNextPage()}
          />
        </>
      )}
    </section>
  );
}

/** Lo que hizo el equipo sobre la cuenta (ajustes) y sobre su perfil de fotógrafo. */
function UserActions({ userId, creatorId }: { userId: string; creatorId: string | undefined }) {
  const onUser = useAdminActions(userId);
  const onCreator = useAdminActions(creatorId, creatorId !== undefined);
  const actions = onUser.isError ? onUser : onCreator.isError ? onCreator : onUser;
  const items =
    onUser.data && (creatorId === undefined || onCreator.data)
      ? [
          ...onUser.data.items,
          ...(creatorId === undefined ? [] : (onCreator.data?.items ?? [])),
        ].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      : undefined;
  return (
    <section aria-labelledby="historial" className="space-y-3">
      <h3 id="historial" className="text-xl font-bold">
        Acciones del equipo sobre esta cuenta
      </h3>
      {actions.isError ? (
        <ErrorState message={errorMessage(actions.error)} onRetry={() => void actions.refetch()} />
      ) : (
        <ActionList items={items} empty="Ninguna todavía." />
      )}
    </section>
  );
}
