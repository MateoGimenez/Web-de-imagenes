import { PASSWORD_MIN_LENGTH, resetPasswordInputSchema } from '@app/shared';
import { type SubmitEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button, ButtonLink } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { AuthShell } from '../../features/auth/AuthShell';
import { useResetPassword } from '../../features/auth/use-auth';
import { errorMessage } from '../../lib/api-client';
import { type FieldErrors, parseForm } from '../../lib/forms';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const reset = useResetPassword();
  const [errors, setErrors] = useState<FieldErrors>({});

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseForm(resetPasswordInputSchema, event.currentTarget);
    setErrors(parsed.ok ? {} : parsed.errors);
    if (parsed.ok) reset.mutate(parsed.data);
  }

  if (reset.isSuccess) {
    return (
      <AuthShell title="Contraseña actualizada" intro="Por seguridad cerramos todas tus sesiones.">
        <title>Contraseña actualizada</title>
        <Notice tone="success">{reset.data.message}</Notice>
        <ButtonLink to="/ingresar" size="lg">
          Ingresar
        </ButtonLink>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Nueva contraseña"
      footer={
        <Link to="/recuperar-clave" className="font-semibold underline">
          Pedir otro enlace
        </Link>
      }
    >
      <title>Nueva contraseña</title>
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <input type="hidden" name="token" value={searchParams.get('token') ?? ''} />
        <TextField
          name="password"
          type="password"
          label="Nueva contraseña"
          hint={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres.`}
          autoComplete="new-password"
          error={errors.password}
        />
        {errors.token && (
          <Notice tone="error">El enlace está incompleto o venció. Pedí uno nuevo.</Notice>
        )}
        {reset.isError && <Notice tone="error">{errorMessage(reset.error)}</Notice>}
        <Button
          type="submit"
          size="lg"
          className="w-full"
          pending={reset.isPending}
          pendingLabel="Guardando…"
        >
          Guardar contraseña
        </Button>
      </form>
    </AuthShell>
  );
}
