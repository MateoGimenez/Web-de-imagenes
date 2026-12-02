import { Navigate, Outlet, useLocation } from 'react-router';
import { useMe } from './use-auth';

/** Envuelve rutas privadas: si no hay sesión, manda al login y vuelve después. */
export function RequireAuth() {
  const { data, isPending } = useMe();
  const location = useLocation();

  if (isPending) return <p className="text-neutral-500">Cargando…</p>;
  if (!data?.user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/ingresar?next=${next}`} replace />;
  }
  return <Outlet />;
}
