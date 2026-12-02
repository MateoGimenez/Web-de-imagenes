import { PASSWORD_MIN_LENGTH, registerInputSchema } from '@app/shared';
import { type SubmitEvent, useState } from 'react';
import { Link } from 'react-router';
import { Alert, FormCard, SubmitButton, TextField } from '../../components/form';
import { useRegister } from '../../features/auth/use-auth';
import { errorMessage } from '../../lib/api-client';
import { type FieldErrors, parseForm } from '../../lib/forms';

export function RegisterPage() {
  const register = useRegister();
  const [errors, setErrors] = useState<FieldErrors>({});

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseForm(registerInputSchema, event.currentTarget);
    setErrors(parsed.ok ? {} : parsed.errors);
    if (parsed.ok) register.mutate(parsed.data);
  }

  if (register.isSuccess) {
    return (
      <FormCard title="Revisá tu email">
        <Alert tone="success">{register.data.message}</Alert>
        <Link to="/ingresar" className="text-sm underline">
          Ir a iniciar sesión
        </Link>
      </FormCard>
    );
  }

  return (
    <FormCard title="Crear cuenta">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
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
          label={`Contraseña (mínimo ${PASSWORD_MIN_LENGTH} caracteres)`}
          autoComplete="new-password"
          error={errors.password}
        />
        {register.isError && <Alert tone="error">{errorMessage(register.error)}</Alert>}
        <SubmitButton pending={register.isPending}>Crear cuenta</SubmitButton>
      </form>
      <p className="text-sm">
        ¿Ya tenés cuenta?{' '}
        <Link to="/ingresar" className="underline">
          Iniciá sesión
        </Link>
      </p>
    </FormCard>
  );
}
