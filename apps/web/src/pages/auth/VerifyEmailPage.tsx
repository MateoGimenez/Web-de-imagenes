import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { ButtonLink } from '../../components/ui/Button';
import { Notice } from '../../components/ui/Notice';
import { Spinner } from '../../components/ui/Spinner';
import { AuthShell } from '../../features/auth/AuthShell';
import { useVerifyEmail } from '../../features/auth/use-auth';
import { errorMessage } from '../../lib/api-client';

/** Se abre desde el enlace del email: confirma el token automáticamente. */
export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const verify = useVerifyEmail();
  const { mutate } = verify;
  // El token es de un solo uso: evitamos mandarlo dos veces (StrictMode monta dos veces).
  const sentRef = useRef(false);

  useEffect(() => {
    if (sentRef.current || !token) return;
    sentRef.current = true;
    mutate(token);
  }, [token, mutate]);

  return (
    <AuthShell title="Confirmar email">
      <title>Confirmar email</title>
      {!token && (
        <Notice tone="error">El enlace está incompleto. Abrilo de nuevo desde el email.</Notice>
      )}
      {verify.isPending && token && (
        <p role="status" className="flex items-center gap-3 font-semibold">
          <Spinner className="size-5" /> Confirmando…
        </p>
      )}
      {verify.isSuccess && <Notice tone="success">{verify.data.message}</Notice>}
      {verify.isError && <Notice tone="error">{errorMessage(verify.error)}</Notice>}
      {!verify.isPending && (
        <ButtonLink to="/cuenta" size="lg">
          Ir a mi cuenta
        </ButtonLink>
      )}
    </AuthShell>
  );
}
