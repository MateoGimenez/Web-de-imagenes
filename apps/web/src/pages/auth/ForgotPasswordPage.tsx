import { forgotPasswordInputSchema } from '@app/shared';
import { type SubmitEvent, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { AuthShell } from '../../features/auth/AuthShell';
import { useForgotPassword } from '../../features/auth/use-auth';
import { errorMessage } from '../../lib/api-client';
import { type FieldErrors, parseForm } from '../../lib/forms';

export function ForgotPasswordPage() {
  const forgot = useForgotPassword();
  const [errors, setErrors] = useState<FieldErrors>({});

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseForm(forgotPasswordInputSchema, event.currentTarget);
    setErrors(parsed.ok ? {} : parsed.errors);
    if (parsed.ok) forgot.mutate(parsed.data);
  }

  return (
    <AuthShell
      title="Recuperar contraseña"
      intro="Escribí el email de tu cuenta y te mandamos un enlace para elegir una contraseña nueva."
      footer={
        <Link to="/ingresar" className="font-semibold underline">
          Volver a ingresar
        </Link>
      }
    >
      <title>Recuperar contraseña</title>
      {forgot.isSuccess ? (
        <Notice tone="success">{forgot.data.message}</Notice>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <TextField
            name="email"
            type="email"
            label="Email de tu cuenta"
            autoComplete="email"
            error={errors.email}
          />
          {forgot.isError && <Notice tone="error">{errorMessage(forgot.error)}</Notice>}
          <Button
            type="submit"
            size="lg"
            className="w-full"
            pending={forgot.isPending}
            pendingLabel="Enviando…"
          >
            Enviar enlace
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
