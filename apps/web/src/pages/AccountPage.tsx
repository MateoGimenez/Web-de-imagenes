import { activateCreatorInputSchema, type SessionUser } from '@app/shared';
import { type SubmitEvent, useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { Button, ButtonLink } from '../components/ui/Button';
import { TextField } from '../components/ui/Field';
import { Container, PageBand, SectionHeading } from '../components/ui/Layout';
import { Notice } from '../components/ui/Notice';
import { useToast } from '../components/ui/toast-context';
import { PasswordSection } from '../features/account/PasswordSection';
import { SessionsSection } from '../features/account/SessionsSection';
import { useActivateCreator, useMe, useResendVerification } from '../features/auth/use-auth';
import { useSite } from '../features/site/use-site';
import { errorMessage } from '../lib/api-client';
import { type FieldErrors, parseForm } from '../lib/forms';

const ROLE_LABELS: Record<SessionUser['role'], string> = {
  USER: 'Usuario',
  CREATOR: 'Fotógrafo',
  ADMIN: 'Administrador',
};

export function AccountPage() {
  const { data } = useMe();
  const user = data?.user;
  const location = useLocation();
  const site = useSite().data;

  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [location.hash]);

  if (!user) return null; // RequireAuth ya garantiza la sesión.

  return (
    <>
      <title>Mi cuenta</title>
      <PageBand title="Mi cuenta" meta={user.email} />
      <Container className="mt-10 grid gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section className="space-y-4">
          <SectionHeading>Datos</SectionHeading>
          <dl className="divide-y divide-rule">
            <Row label="Email" value={user.email} />
            <Row label="Tipo de cuenta" value={ROLE_LABELS[user.role]} />
            <Row label="Email confirmado" value={user.emailVerified ? 'Sí' : 'Todavía no'} />
            {user.creatorHandle && <Row label="Perfil público" value={`@${user.creatorHandle}`} />}
          </dl>
          {!user.emailVerified && <ResendVerification />}
          <div className="flex flex-wrap gap-3 pt-2">
            <ButtonLink to="/mis-fotos" variant="outline">
              Mis fotos
            </ButtonLink>
            <ButtonLink to="/billetera" variant="outline">
              Billetera
            </ButtonLink>
          </div>
        </section>
        {/* El sitio es de un solo fotógrafo: esta sección solo la ve el admin (o quien ya tiene
            perfil). Los clientes no tienen nada que activar. */}
        {(user.creatorHandle !== null || user.role === 'ADMIN' || site?.creatorSignupOpen) && (
          <section id="fotografo" className="scroll-mt-24 space-y-4">
            <SectionHeading>Perfil de fotógrafo</SectionHeading>
            {user.creatorHandle ? (
              <div className="space-y-4">
                <p className="text-ink-soft">
                  Tu perfil está activo. Subí fotos, poné precios y mirá tus ventas desde el panel.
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
        <PasswordSection />
        <SessionsSection />
      </Container>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="font-semibold break-all">{value}</dd>
    </div>
  );
}

function ResendVerification() {
  const resend = useResendVerification();
  return (
    <div className="space-y-3 border border-line bg-paper-sunken p-4">
      <p className="font-medium">
        Confirmá tu email para comprar coins, desbloquear fotos o ser fotógrafo.
      </p>
      {resend.isSuccess && <Notice tone="success">{resend.data.message}</Notice>}
      {resend.isError && <Notice tone="error">{errorMessage(resend.error)}</Notice>}
      <Button
        variant="ink"
        size="sm"
        pending={resend.isPending}
        onClick={() => {
          resend.mutate();
        }}
      >
        Reenviar email de confirmación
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
        Activá tu perfil para publicar fotos y venderlas con coins. Elegí cómo te van a ver.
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
