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
 * Tapa de cada página: el título de sala sobre la pared iluminada por el riel.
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
    <section className="relative isolate overflow-hidden border-b border-rule bg-wall">
      <Container className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pt-14 pb-10 sm:pt-20">
        <div className="min-w-0">
          <h1 className="text-[clamp(2.25rem,5.5vw,4rem)] display">{title}</h1>
          {meta && <div className="mt-4 [overflow-wrap:anywhere] text-ink-soft">{meta}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
      </Container>
    </section>
  );
}

/** Encabezado de sección: título de sala y un filete fino debajo. */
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
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
      <h2 id={id} className="text-[1.75rem] display sm:text-4xl">
        {children}
      </h2>
      {aside && <div className="text-sm text-ink-soft">{aside}</div>}
    </div>
  );
}
