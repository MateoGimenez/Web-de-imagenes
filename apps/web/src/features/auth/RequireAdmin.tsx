import { Outlet } from 'react-router';
import { ButtonLink } from '../../components/ui/Button';
import { Container } from '../../components/ui/Layout';
import { EmptyState } from '../../components/ui/States';
import { useMe } from './use-auth';

/**
 * Solo para admins (va dentro de RequireAuth). Es solo comodidad de la interfaz:
 * la API rechaza cada pedido de /api/admin si el usuario no es ADMIN.
 */
export function RequireAdmin() {
  const { data } = useMe();
  if (data?.user?.role !== 'ADMIN') {
    return (
      <Container className="py-16">
        <title>Sin acceso</title>
        <EmptyState title="Sin acceso" action={<ButtonLink to="/">Ir al inicio</ButtonLink>}>
          Esta sección es solo para el equipo del sitio.
        </EmptyState>
      </Container>
    );
  }
  return <Outlet />;
}
