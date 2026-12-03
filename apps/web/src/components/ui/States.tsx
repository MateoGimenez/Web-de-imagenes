import type { ReactNode } from 'react';
import { Button } from './Button';
import { Container } from './Layout';
import { Spinner } from './Spinner';

/** Carga de una sección entera. */
export function Loading({ label = 'Cargando…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-16 text-ink-soft">
      <Spinner className="size-5" />
      <span className="font-medium">{label}</span>
    </div>
  );
}

/** Estado vacío: un título claro, una explicación y (opcional) la acción para salir de ahí. */
export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="border-y-2 border-ink py-12 text-center">
      <p className="text-4xl display sm:text-5xl">{title}</p>
      {children && <div className="mx-auto mt-3 max-w-prose text-ink-soft">{children}</div>}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}

/** Error al cargar algo, con opción de reintentar. */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="border-y-2 border-danger bg-danger-soft px-4 py-8 text-center">
      <p className="font-semibold text-danger">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          Reintentar
        </Button>
      )}
    </div>
  );
}

/** Mientras baja el código de una pantalla que se carga aparte (solo en la primera visita). */
export function PageLoading() {
  return (
    <Container>
      <Loading />
    </Container>
  );
}
