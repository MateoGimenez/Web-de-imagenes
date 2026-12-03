import { useEffect } from 'react';
import { Link, isRouteErrorResponse, useRouteError } from 'react-router';
import { Button, ButtonLink } from '../components/ui/Button';
import { Container } from '../components/ui/Layout';
import { BRAND_NAME } from '../config/brand';
import { reportClientError } from '../lib/error-reporting';
import { NotFoundPage } from './NotFoundPage';

/**
 * Pantalla cuando una página se rompe al mostrarse. Reemplaza todo el sitio (el error
 * pudo venir del propio encabezado), así que trae su propia cabecera mínima.
 */
export function RouteErrorPage() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;

  useEffect(() => {
    if (!notFound) reportClientError(error, 'render');
  }, [error, notFound]);

  return (
    <div className="min-h-dvh bg-paper text-ink">
      <header className="border-b-[3px] border-ink">
        <Container className="flex h-16 items-center">
          <Link to="/" className="text-[2rem] display leading-none tracking-tight">
            {BRAND_NAME}
          </Link>
        </Container>
      </header>
      <main>{notFound ? <NotFoundPage /> : <BrokenPage />}</main>
    </div>
  );
}

function BrokenPage() {
  return (
    <Container className="py-16 sm:py-24">
      <title>Algo salió mal</title>
      <p aria-hidden className="text-[clamp(4.5rem,18vw,10rem)] numeral leading-none text-club">
        Suspendido
      </p>
      <h1 className="mt-4 text-5xl display sm:text-6xl">Esta página se cortó a mitad de camino</h1>
      <p className="mt-4 max-w-prose text-ink-soft">
        Tuvimos un error al mostrarla. Recargá la página; si sigue igual, volvé al inicio y probá de
        nuevo en un rato. Tus coins y tus fotos no se tocaron.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button
          onClick={() => {
            window.location.reload();
          }}
        >
          Recargar la página
        </Button>
        <ButtonLink to="/" variant="outline">
          Ir al inicio
        </ButtonLink>
      </div>
    </Container>
  );
}
