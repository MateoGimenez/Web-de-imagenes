import type { SessionInfo } from '@app/shared';
import { Button } from '../../components/ui/Button';
import { SectionHeading } from '../../components/ui/Layout';
import { Notice } from '../../components/ui/Notice';
import { ErrorState, Loading } from '../../components/ui/States';
import { errorMessage } from '../../lib/api-client';
import { describeDevice, formatLastSeen } from './device';
import { useRevokeOtherSessions, useRevokeSession, useSessions } from './use-account';

const startedAt = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium' });

/** Dónde está abierta la cuenta, con la opción de cerrar las sesiones que no reconozcas. */
export function SessionsSection() {
  const sessions = useSessions();
  const revokeOthers = useRevokeOtherSessions();
  const items = sessions.data?.items ?? [];
  const others = items.filter((s) => !s.current).length;

  return (
    <section aria-labelledby="sesiones" className="space-y-4">
      <SectionHeading id="sesiones">Sesiones abiertas</SectionHeading>
      <p className="text-ink-soft">
        Los navegadores y dispositivos donde entraste. Si hay uno que no reconocés, cerralo y cambiá
        tu contraseña.
      </p>
      {sessions.isPending ? (
        <Loading label="Cargando sesiones…" />
      ) : sessions.isError ? (
        <ErrorState
          message={errorMessage(sessions.error)}
          onRetry={() => {
            void sessions.refetch();
          }}
        />
      ) : (
        <ul className="divide-y divide-rule border-y border-line">
          {items.map((session) => (
            <SessionRow key={session.id} session={session} />
          ))}
        </ul>
      )}
      {revokeOthers.isSuccess && (
        <Notice tone="success">
          {revokeOthers.data.revoked === 1
            ? 'Cerramos 1 sesión.'
            : `Cerramos ${String(revokeOthers.data.revoked)} sesiones.`}
        </Notice>
      )}
      {revokeOthers.isError && <Notice tone="error">{errorMessage(revokeOthers.error)}</Notice>}
      {others > 0 && (
        <Button
          variant="outline"
          pending={revokeOthers.isPending}
          pendingLabel="Cerrando…"
          onClick={() => {
            revokeOthers.mutate();
          }}
        >
          Cerrar las otras sesiones
        </Button>
      )}
    </section>
  );
}

function SessionRow({ session }: { session: SessionInfo }) {
  const revoke = useRevokeSession();
  const device = describeDevice(session.userAgent);

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
      <div className="min-w-0">
        <p className="font-semibold">
          {device}
          {session.current && (
            <span className="ml-2 rounded-full bg-club px-2 py-0.5 align-middle text-xs font-semibold text-white">
              Este dispositivo
            </span>
          )}
        </p>
        <p className="text-sm text-ink-soft">
          {session.current ? 'Activa ahora' : `Activa ${formatLastSeen(session.lastSeenAt)}`}
          {' · '}
          Desde el {startedAt.format(new Date(session.createdAt))}
        </p>
        {revoke.isError && (
          <p role="alert" className="mt-1 text-sm font-semibold text-danger">
            {errorMessage(revoke.error)}
          </p>
        )}
      </div>
      {!session.current && (
        <Button
          variant="outline"
          size="sm"
          pending={revoke.isPending}
          aria-label={`Cerrar la sesión de ${device}`}
          onClick={() => {
            revoke.mutate(session.id);
          }}
        >
          Cerrar
        </Button>
      )}
    </li>
  );
}
