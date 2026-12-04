import { Navigate } from 'react-router';

/** "Mis fotos" ahora vive en Mi cuenta: los enlaces viejos siguen andando. */
export function MyPhotosPage() {
  return <Navigate to="/cuenta" replace />;
}
