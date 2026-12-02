import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Alert, FormCard } from '../../components/form';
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
    <FormCard title="Confirmar email">
      {!token && <Alert tone="error">El enlace está incompleto.</Alert>}
      {verify.isPending && token && <p>Confirmando…</p>}
      {verify.isSuccess && <Alert tone="success">{verify.data.message}</Alert>}
      {verify.isError && <Alert tone="error">{errorMessage(verify.error)}</Alert>}
      <Link to="/cuenta" className="text-sm underline">
        Ir a mi cuenta
      </Link>
    </FormCard>
  );
}
