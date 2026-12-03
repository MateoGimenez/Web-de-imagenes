import { activateCreatorInputSchema, type SessionUser } from '@app/shared';
import { type SubmitEvent, useState } from 'react';
import { Link } from 'react-router';
import { Alert, SubmitButton, TextField } from '../components/form';
import { useActivateCreator, useMe, useResendVerification } from '../features/auth/use-auth';
import { WalletPanel } from '../features/wallet/WalletPanel';
import { errorMessage } from '../lib/api-client';
import { type FieldErrors, parseForm } from '../lib/forms';

const ROLE_LABELS: Record<SessionUser['role'], string> = {
  USER: 'Usuario',
  CREATOR: 'Creador',
  ADMIN: 'Administrador',
};

export function AccountPage() {
  const { data } = useMe();
  const user = data?.user;
  if (!user) return null; // RequireAuth ya garantiza la sesión.

  return (
    <section className="mx-auto max-w-lg space-y-6">
      <h1 className="text-2xl font-semibold">Mi cuenta</h1>
      <dl className="space-y-2 rounded-2xl bg-white p-6 shadow-sm">
        <Row label="Email" value={user.email} />
        <Row label="Rol" value={ROLE_LABELS[user.role]} />
        <Row label="Email confirmado" value={user.emailVerified ? 'Sí' : 'No'} />
        {user.creatorHandle && <Row label="Perfil de creador" value={`@${user.creatorHandle}`} />}
      </dl>
      <WalletPanel canBuy={user.emailVerified} />
      {user.creatorHandle && (
        <div className="flex flex-wrap gap-4">
          <Link to="/creador" className="rounded-lg bg-neutral-900 px-4 py-2 text-white">
            Ir al panel de creador
          </Link>
          <Link to={`/c/${user.creatorHandle}`} className="px-4 py-2 underline">
            Ver mi perfil público
          </Link>
        </div>
      )}
      {!user.emailVerified && <ResendVerification />}
      {user.emailVerified && !user.creatorHandle && <ActivateCreatorForm />}
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-neutral-500">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

function ResendVerification() {
  const resend = useResendVerification();
  return (
    <div className="space-y-3 rounded-2xl bg-white p-6 shadow-sm">
      <p>Confirmá tu email para comprar coins, desbloquear imágenes o ser creador.</p>
      {resend.isSuccess && <Alert tone="success">{resend.data.message}</Alert>}
      {resend.isError && <Alert tone="error">{errorMessage(resend.error)}</Alert>}
      <button
        type="button"
        onClick={() => {
          resend.mutate();
        }}
        disabled={resend.isPending}
        className="rounded-lg border border-neutral-300 px-4 py-2 disabled:opacity-60"
      >
        Reenviar email de confirmación
      </button>
    </div>
  );
}

function ActivateCreatorForm() {
  const activate = useActivateCreator();
  const [errors, setErrors] = useState<FieldErrors>({});

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseForm(activateCreatorInputSchema, event.currentTarget);
    setErrors(parsed.ok ? {} : parsed.errors);
    if (parsed.ok) activate.mutate(parsed.data);
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="space-y-4 rounded-2xl bg-white p-6 shadow-sm"
    >
      <h2 className="text-lg font-semibold">Activar perfil de creador</h2>
      <TextField name="displayName" label="Nombre público" error={errors.displayName} />
      <TextField name="handle" label="Usuario (para tu enlace público)" error={errors.handle} />
      {activate.isError && <Alert tone="error">{errorMessage(activate.error)}</Alert>}
      <SubmitButton pending={activate.isPending}>Activar</SubmitButton>
    </form>
  );
}
