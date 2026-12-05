import { loginInputSchema } from '@app/shared';
import { type SubmitEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { AuthShell } from '../../features/auth/AuthShell';
import { useLogin } from '../../features/auth/use-auth';
import { errorMessage } from '../../lib/api-client';
import { type FieldErrors, focusFirstInvalid, parseForm, safeNextPath } from '../../lib/forms';

export function LoginPage() {
  const login = useLogin();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [errors, setErrors] = useState<FieldErrors>({});
  const next = safeNextPath(searchParams.get('next'));
  const registerLink = next === '/' ? '/registro' : `/registro?next=${encodeURIComponent(next)}`;

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseForm(loginInputSchema, event.currentTarget);
    setErrors(parsed.ok ? {} : parsed.errors);
    if (!parsed.ok) {
      // El error anterior del servidor ya no corresponde a lo que se está mandando.
      login.reset();
      focusFirstInvalid(event.currentTarget);
    }
    if (!parsed.ok) return;

    login.mutate(parsed.data, {
      onSuccess: () => void navigate(next, { replace: true }),
    });
  }

  return (
    <AuthShell
      title="Ingresar"
      intro="Entrá para pagar tu carrito y descargar tus fotos en calidad original."
      footer={
        <p>
          ¿No tenés cuenta?{' '}
          <Link to={registerLink} className="font-semibold underline">
            Creá una
          </Link>
        </p>
      }
    >
      <title>Ingresar</title>
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <TextField
          name="email"
          type="email"
          label="Email"
          autoComplete="email"
          error={errors.email}
        />
        <TextField
          name="password"
          type="password"
          label="Contraseña"
          autoComplete="current-password"
          error={errors.password}
        />
        {login.isError && <Notice tone="error">{errorMessage(login.error)}</Notice>}
        <Button
          type="submit"
          size="lg"
          className="w-full"
          pending={login.isPending}
          pendingLabel="Ingresando…"
        >
          Ingresar
        </Button>
        <p className="text-sm">
          <Link to="/recuperar-clave" className="underline">
            Olvidé mi contraseña
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
