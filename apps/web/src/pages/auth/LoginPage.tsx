import { loginInputSchema } from '@app/shared';
import { type SubmitEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Alert, FormCard, SubmitButton, TextField } from '../../components/form';
import { useLogin } from '../../features/auth/use-auth';
import { errorMessage } from '../../lib/api-client';
import { type FieldErrors, parseForm, safeNextPath } from '../../lib/forms';

export function LoginPage() {
  const login = useLogin();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [errors, setErrors] = useState<FieldErrors>({});

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseForm(loginInputSchema, event.currentTarget);
    setErrors(parsed.ok ? {} : parsed.errors);
    if (!parsed.ok) return;

    login.mutate(parsed.data, {
      onSuccess: () => void navigate(safeNextPath(searchParams.get('next')), { replace: true }),
    });
  }

  return (
    <FormCard title="Iniciar sesión">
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
          label="Contraseña"
          autoComplete="current-password"
          error={errors.password}
        />
        {login.isError && <Alert tone="error">{errorMessage(login.error)}</Alert>}
        <SubmitButton pending={login.isPending}>Ingresar</SubmitButton>
      </form>
      <div className="flex justify-between text-sm">
        <Link to="/recuperar-clave" className="underline">
          Olvidé mi contraseña
        </Link>
        <Link to="/registro" className="underline">
          Crear cuenta
        </Link>
      </div>
    </FormCard>
  );
}
