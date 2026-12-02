import { PASSWORD_MIN_LENGTH, resetPasswordInputSchema } from '@app/shared';
import { type SubmitEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Alert, FormCard, SubmitButton, TextField } from '../../components/form';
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
      <FormCard title="Contraseña actualizada">
        <Alert tone="success">{reset.data.message}</Alert>
        <Link to="/ingresar" className="text-sm underline">
          Iniciar sesión
        </Link>
      </FormCard>
    );
  }

  return (
    <FormCard title="Nueva contraseña">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <input type="hidden" name="token" value={searchParams.get('token') ?? ''} />
        <TextField
          name="password"
          type="password"
          label={`Nueva contraseña (mínimo ${PASSWORD_MIN_LENGTH} caracteres)`}
          autoComplete="new-password"
          error={errors.password}
        />
        {errors.token && <Alert tone="error">{errors.token}</Alert>}
        {reset.isError && <Alert tone="error">{errorMessage(reset.error)}</Alert>}
        <SubmitButton pending={reset.isPending}>Guardar contraseña</SubmitButton>
      </form>
    </FormCard>
  );
}
