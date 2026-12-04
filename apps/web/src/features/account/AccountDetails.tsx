import { activateCreatorInputSchema, type SessionUser } from '@app/shared';
import { type SubmitEvent, useState } from 'react';
import { Button, ButtonLink } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { SectionHeading } from '../../components/ui/Layout';
import { Notice } from '../../components/ui/Notice';
import { useToast } from '../../components/ui/toast-context';
import { errorMessage } from '../../lib/api-client';
import { type FieldErrors, parseForm } from '../../lib/forms';
import { useActivateCreator, useResendVerification } from '../auth/use-auth';
import { useSite } from '../site/use-site';
import { PasswordSection } from './PasswordSection';
import { SessionsSection } from './SessionsSection';

const ROLE_LABELS: Record<SessionUser['role'], string> = {
  USER: 'Cliente',
  CREATOR: 'Fotógrafo',
  ADMIN: 'Administrador',
};

/** "Datos": la cuenta, el perfil de fotógrafo (si corresponde), la contraseña y las sesiones. */
export function AccountDetails({ user }: { user: SessionUser }) {
  const site = useSite().data;
  // El sitio es de un solo fotógrafo: el perfil solo lo ve quien ya lo tiene, el admin, o todos
  // si el registro de fotógrafos está abierto. Los clientes no tienen nada que activar.
  const showCreator =
    user.creatorHandle !== null || user.role === 'ADMIN' || site?.creatorSignupOpen === true;

  return (
    <div className="grid gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="space-y-14">
        <section aria-labelledby="datos" className="space-y-4">
          <SectionHeading id="datos">Tu cuenta</SectionHeading>
          <dl className="divide-y divide-rule">
            <Row label="Email" value={user.email} />
            <Row label="Tipo de cuenta" value={ROLE_LABELS[user.role]} />
            <Row
              label="Email confirmado"
              value={user.emailVerified ? 'Sí' : 'Todavía no'}
              tone={user.emailVerified ? undefined : 'text-danger'}
            />
            {user.creatorHandle && <Row label="Perfil público" value={`@${user.creatorHandle}`} />}
          </dl>
          {!user.emailVerified && <ResendVerification />}
        </section>

        {showCreator && (
          <section
            id="fotografo"
            aria-labelledby="fotografo-titulo"
            className="scroll-mt-24 space-y-4"
          >
            <SectionHeading id="fotografo-titulo">Perfil de fotógrafo</SectionHeading>
            {user.creatorHandle ? (
              <div className="space-y-4">
                <p className="text-ink-soft">
                  Tu perfil está activo. Subí fotos, poné el precio de cada evento y mirá tus ventas
                  desde el panel.
                </p>
                <div className="flex flex-wrap gap-3">
                  <ButtonLink to="/creador">Ir al panel</ButtonLink>
                  <ButtonLink to={`/c/${user.creatorHandle}`} variant="outline">
                    Ver mi perfil público
                  </ButtonLink>
                </div>
              </div>
            ) : user.emailVerified ? (
              <ActivateCreatorForm />
            ) : (
              <p className="text-ink-soft">
                Confirmá tu email para activar tu perfil de fotógrafo y empezar a publicar.
              </p>
            )}
          </section>
        )}
      </div>

      <div className="space-y-14">
        <PasswordSection />
        <SessionsSection />
      </div>
    </div>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone?: string | undefined }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3">
      <dt className="text-ink-soft">{label}</dt>
      <dd className={`font-semibold break-all ${tone ?? ''}`}>{value}</dd>
    </div>
  );
}

/** Reenviar el email de confirmación (sin confirmar no se puede comprar). */
export function ResendVerification({ compact = false }: { compact?: boolean }) {
  const resend = useResendVerification();
  return (
    <div
      className={
        compact
          ? 'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'
          : 'space-y-3 border border-line bg-paper-sunken p-4'
      }
    >
      <div className="space-y-1">
        <p className="font-semibold">Confirmá tu email para poder comprar fotos.</p>
        <p className="text-sm text-ink-soft">
          Te mandamos un enlace al registrarte. Si no lo encontrás, revisá el correo no deseado o
          pedí otro.
        </p>
        {resend.isSuccess && <Notice tone="success">{resend.data.message}</Notice>}
        {resend.isError && <Notice tone="error">{errorMessage(resend.error)}</Notice>}
      </div>
      <Button
        variant="ink"
        size="sm"
        className="shrink-0 self-start sm:self-auto"
        pending={resend.isPending}
        pendingLabel="Enviando…"
        onClick={() => {
          resend.mutate();
        }}
      >
        Reenviar el email
      </Button>
    </div>
  );
}

function ActivateCreatorForm() {
  const activate = useActivateCreator();
  const [errors, setErrors] = useState<FieldErrors>({});
  const toast = useToast();

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseForm(activateCreatorInputSchema, event.currentTarget);
    setErrors(parsed.ok ? {} : parsed.errors);
    if (parsed.ok) {
      activate.mutate(parsed.data, {
        onSuccess: () => {
          toast({ message: '¡Listo! Ya podés publicar fotos desde el panel.' });
        },
      });
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <p className="text-ink-soft">
        Activá tu perfil para publicar fotos y venderlas. Elegí cómo te van a ver.
      </p>
      <TextField
        name="displayName"
        label="Nombre público"
        hint="Tu nombre o el de tu estudio. Aparece grande en tu perfil."
        autoComplete="name"
        error={errors.displayName}
      />
      <TextField
        name="handle"
        label="Usuario"
        hint="Para tu enlace: /c/usuario. Minúsculas, números, guion o guion bajo."
        autoCapitalize="none"
        spellCheck={false}
        error={errors.handle}
      />
      {activate.isError && <Notice tone="error">{errorMessage(activate.error)}</Notice>}
      <Button type="submit" pending={activate.isPending} pendingLabel="Activando…">
        Activar perfil de fotógrafo
      </Button>
    </form>
  );
}
