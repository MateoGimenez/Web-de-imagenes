import { Navigate, Outlet, useLocation } from 'react-router';
import { ErrorState, Loading } from '../../components/ui/States';
import { Container } from '../../components/ui/Layout';
import { errorMessage } from '../../lib/api-client';
import { useMe } from './use-auth';

/** Envuelve rutas privadas: si no hay sesión, manda al login y vuelve después. */
export function RequireAuth() {
  const { data, isPending, isError, error, refetch } = useMe();
  const location = useLocation();

  if (isPending) {
    return (
      <Container>
        <Loading />
      </Container>
    );
  }
  // Si no pudimos saber quién es (servidor caído, sin red), no lo tratamos como deslogueado:
  // mandarlo al login sería engañoso. Solo `user: null` significa "sin sesión".
  if (isError && !data) {
    return (
      <Container className="py-12">
        <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
      </Container>
    );
  }
  if (!data.user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/ingresar?next=${next}`} replace />;
  }
  return <Outlet />;
}
