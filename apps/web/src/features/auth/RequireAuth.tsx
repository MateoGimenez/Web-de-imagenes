import { Navigate, Outlet, useLocation } from 'react-router';
import { Loading } from '../../components/ui/States';
import { Container } from '../../components/ui/Layout';
import { useMe } from './use-auth';

/** Envuelve rutas privadas: si no hay sesión, manda al login y vuelve después. */
export function RequireAuth() {
  const { data, isPending } = useMe();
  const location = useLocation();

  if (isPending) {
    return (
      <Container>
        <Loading />
      </Container>
    );
  }
  if (!data?.user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/ingresar?next=${next}`} replace />;
  }
  return <Outlet />;
}
