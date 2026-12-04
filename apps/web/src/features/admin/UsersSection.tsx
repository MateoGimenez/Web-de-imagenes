import { type AdminUser, adminUserQuerySchema } from '@app/shared';
import { Search } from 'lucide-react';
import { type SubmitEvent, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { errorMessage } from '../../lib/api-client';
import { Chip, SheetSkeleton } from './AdminKit';
import { ROLE_LABELS } from './labels';
import { useAdminUserSearch } from './use-admin';
import { UserDetail } from './UserDetail';

/** Buscar usuarios por email o @usuario; al elegir uno se abre su ficha. */
export function UsersSection() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selected = searchParams.get('usuario');

  function select(userId: string | null) {
    setSearchParams(
      (params) => {
        if (userId) params.set('usuario', userId);
        else params.delete('usuario');
        return params;
      },
      { replace: true },
    );
  }

  if (selected) {
    return (
      <UserDetail
        userId={selected}
        onBack={() => {
          select(null);
        }}
      />
    );
  }
  return <UserSearch onSelect={select} />;
}

function UserSearch({ onSelect }: { onSelect: (userId: string) => void }) {
  const [q, setQ] = useState('');
  const [error, setError] = useState<string>();
  const results = useAdminUserSearch(q);
  const items = results.data?.items ?? [];

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = adminUserQuerySchema.shape.q.safeParse(
      new FormData(event.currentTarget).get('q'),
    );
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    setQ(parsed.data);
  }

  return (
    <section aria-labelledby="usuarios" className="space-y-5">
      <h2 id="usuarios" className="sr-only">
        Usuarios
      </h2>
      <form onSubmit={onSubmit} role="search" noValidate className="flex items-start gap-2">
        <TextField
          name="q"
          type="search"
          label="Buscar usuario"
          placeholder="Email o @usuario del fotógrafo"
          defaultValue={q}
          error={error}
          className="w-80 max-w-[calc(100vw-7rem)]"
        />
        <Button
          type="submit"
          variant="ink"
          className="mt-[1.6rem]"
          icon={<Search aria-hidden className="size-4" />}
        >
          <span className="sr-only sm:not-sr-only">Buscar</span>
        </Button>
      </form>

      {q === '' ? (
        <p className="text-ink-soft">
          Buscá por email o por @usuario para ver sus compras, sus pedidos y su perfil de fotógrafo.
        </p>
      ) : results.isPending ? (
        <SheetSkeleton rows={3} />
      ) : results.isError ? (
        <ErrorState message={errorMessage(results.error)} onRetry={() => void results.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title="Sin resultados">No hay usuarios que coincidan con “{q}”.</EmptyState>
      ) : (
        <ul className="border-t border-line" aria-busy={results.isPlaceholderData}>
          {items.map((user) => (
            <UserRow
              key={user.id}
              user={user}
              onSelect={() => {
                onSelect(user.id);
              }}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function UserRow({ user, onSelect }: { user: AdminUser; onSelect: () => void }) {
  return (
    <li className="border-b border-rule">
      <button
        type="button"
        onClick={onSelect}
        className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-1 py-3 text-left hover:bg-paper-sunken"
      >
        <span className="min-w-0">
          <span className="block truncate font-semibold">{user.email}</span>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
            <span>{ROLE_LABELS[user.role]}</span>
            {user.creator && <span>@{user.creator.handle}</span>}
            {user.creator && !user.creator.isActive && (
              <Chip label="Suspendido" className="bg-danger-soft text-danger" />
            )}
            {!user.emailVerified && <span>Email sin verificar</span>}
          </span>
        </span>
        <span className="text-right text-sm text-ink-soft tabular-nums">
          <span className="block text-2xl numeral text-ink">{user.unlockCount}</span>
          {user.unlockCount === 1 ? 'foto comprada' : 'fotos compradas'}
        </span>
      </button>
    </li>
  );
}
