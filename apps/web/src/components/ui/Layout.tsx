import type { ReactNode } from 'react';

/** Ancho de contenido del sitio. */
export function Container({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-10 ${className}`}>
      {children}
    </div>
  );
}

/**
 * Banda azul de club a todo el ancho con el título de la página, como la tapa de un programa.
 * `meta` va debajo del título (datos cortos); `actions`, a la derecha.
 */
export function PageBand({
  title,
  meta,
  actions,
}: {
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="bg-club text-white">
      <Container className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pt-10 pb-7 sm:pt-14">
        <div className="min-w-0">
          <h1 className="text-[clamp(3rem,9vw,6rem)] display">{title}</h1>
          {meta && <div className="mt-3 [overflow-wrap:anywhere] text-club-ink">{meta}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
      </Container>
    </section>
  );
}

/** Encabezado de sección con filete grueso de imprenta. */
export function SectionHeading({
  children,
  aside,
  id,
}: {
  children: ReactNode;
  aside?: ReactNode;
  id?: string;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b-[3px] border-ink pb-2">
      <h2 id={id} className="text-4xl display sm:text-5xl">
        {children}
      </h2>
      {aside && <div className="text-sm text-ink-soft">{aside}</div>}
    </div>
  );
}
