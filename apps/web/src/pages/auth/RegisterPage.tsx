import { PASSWORD_MIN_LENGTH, registerInputSchema } from '@app/shared';
import { type SubmitEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button, ButtonLink } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { AuthShell } from '../../features/auth/AuthShell';
import { useRegister } from '../../features/auth/use-auth';
import { errorMessage } from '../../lib/api-client';
import { type FieldErrors, focusFirstInvalid, parseForm, safeNextPath } from '../../lib/forms';

export function RegisterPage() {
  const register = useRegister();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [searchParams] = useSearchParams();
  const next = safeNextPath(searchParams.get('next'));
  const loginLink = next === '/' ? '/ingresar' : `/ingresar?next=${encodeURIComponent(next)}`;

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseForm(registerInputSchema, event.currentTarget);
    setErrors(parsed.ok ? {} : parsed.errors);
    if (!parsed.ok) {
      // El error anterior del servidor ya no corresponde a lo que se está mandando.
      register.reset();
      focusFirstInvalid(event.currentTarget);
    }
    if (parsed.ok) register.mutate(parsed.data);
  }

  if (register.isSuccess) {
    return (
      <AuthShell
        title="Revisá tu email"
        intro="Te mandamos un enlace para confirmar la cuenta. Sin confirmarla podés mirar, pero no comprar coins ni desbloquear fotos."
      >
        <title>Revisá tu email</title>
        <Notice tone="success">{register.data.message}</Notice>
        <ButtonLink to={loginLink} size="lg">
          Ir a ingresar
        </ButtonLink>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Crear cuenta"
      intro="Con tu cuenta desbloqueás fotos y las guardás en “Mis fotos”. Si sos fotógrafo, después activás tu perfil."
      footer={
        <p>
          ¿Ya tenés cuenta?{' '}
          <Link to={loginLink} className="font-semibold underline">
            Ingresá
          </Link>
        </p>
      }
    >
      <title>Crear cuenta</title>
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
          hint={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres.`}
          autoComplete="new-password"
          error={errors.password}
        />
        {register.isError && <Notice tone="error">{errorMessage(register.error)}</Notice>}
        <Button
          type="submit"
          size="lg"
          className="w-full"
          pending={register.isPending}
          pendingLabel="Creando cuenta…"
        >
          Crear cuenta
        </Button>
      </form>
    </AuthShell>
  );
}
