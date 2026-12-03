import { changePasswordInputSchema, PASSWORD_MIN_LENGTH } from '@app/shared';
import { type SubmitEvent, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { SectionHeading } from '../../components/ui/Layout';
import { Notice } from '../../components/ui/Notice';
import { errorMessage } from '../../lib/api-client';
import { type FieldErrors, focusFirstInvalid, parseForm } from '../../lib/forms';
import { useChangePassword } from './use-account';

/** Cambiar la contraseña con la sesión iniciada. Cierra las sesiones de los otros dispositivos. */
export function PasswordSection() {
  const change = useChangePassword();
  const [errors, setErrors] = useState<FieldErrors>({});

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const parsed = parseForm(changePasswordInputSchema, form);
    setErrors(parsed.ok ? {} : parsed.errors);
    if (!parsed.ok) {
      // El error anterior del servidor ya no corresponde a lo que se está mandando.
      change.reset();
      focusFirstInvalid(form);
    }
    if (!parsed.ok) return;
    change.mutate(parsed.data, {
      onSuccess: () => {
        form.reset();
      },
    });
  }

  return (
    <section aria-labelledby="clave" className="space-y-4">
      <SectionHeading id="clave">Contraseña</SectionHeading>
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <p className="text-ink-soft">
          Al cambiarla, cerramos tu sesión en los otros dispositivos. En este seguís adentro.
        </p>
        <TextField
          name="currentPassword"
          type="password"
          label="Contraseña actual"
          autoComplete="current-password"
          error={errors.currentPassword}
        />
        <TextField
          name="newPassword"
          type="password"
          label="Contraseña nueva"
          hint={`Mínimo ${String(PASSWORD_MIN_LENGTH)} caracteres.`}
          autoComplete="new-password"
          error={errors.newPassword}
        />
        {change.isSuccess && <Notice tone="success">{change.data.message}</Notice>}
        {change.isError && <Notice tone="error">{errorMessage(change.error)}</Notice>}
        <Button type="submit" variant="ink" pending={change.isPending} pendingLabel="Cambiando…">
          Cambiar contraseña
        </Button>
      </form>
    </section>
  );
}
