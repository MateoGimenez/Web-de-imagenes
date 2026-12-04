import type { ReactNode } from 'react';

/*
 * Foto de muestra PROVISORIA (stock, a reemplazar por una del fotógrafo):
 * "Scrum de rugby" de Olga Guryanova, Unsplash (https://unsplash.com/photos/ft7vJxwl2RY),
 * Licencia Unsplash: uso comercial libre, sin atribución obligatoria.
 */
const ENTRANCE_PHOTO =
  'https://images.unsplash.com/photo-1480099225005-2513c8947aec?w=1600&q=80&auto=format&fit=crop';

/**
 * Marco común de ingreso, registro y recuperación: la pared de entrada de la muestra, con una
 * copia colgada y su cartela, y el formulario al lado, sobre papel blanco.
 */
export function AuthShell({
  title,
  intro,
  children,
  footer,
}: {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    // --gutter: lo que sobra a cada lado del contenedor de 1400 px en pantallas anchas. La pared
    // sigue a sangre, pero el título y el formulario se alinean con el encabezado.
    <div className="grid min-h-[calc(100dvh-4rem)] grid-rows-[auto_1fr] [--gutter:max(0px,calc((100vw-1400px)/2))] lg:grid-cols-[1fr_calc(34rem+var(--gutter))] lg:grid-rows-1">
      <section className="relative isolate flex flex-col overflow-hidden border-b border-rule px-4 pt-10 pb-8 bg-wall sm:px-6 lg:border-r lg:border-b-0 lg:pt-16 lg:pr-12 lg:pb-14 lg:pl-[calc(2.5rem+var(--gutter))]">
        <h1 className="text-[clamp(2.25rem,5vw,3.75rem)] display">{title}</h1>
        {intro && <div className="mt-4 max-w-md text-ink-soft">{intro}</div>}
        {/* La copia colgada: marco blanco, sombra de la luz de riel y su cartela debajo. */}
        <figure className="mt-auto hidden pt-12 lg:block">
          <div className="max-w-xl border-[10px] border-paper-raised bg-paper-raised shadow-[0_28px_50px_-30px_oklch(0_0_0/0.55)] outline outline-1 outline-line">
            <img
              src={ENTRANCE_PHOTO}
              alt="Scrum de un partido de rugby a contraluz, con los jugadores trabados"
              className="aspect-[3/2] w-full object-cover"
              loading="lazy"
              decoding="async"
            />
          </div>
          <figcaption className="mt-4 w-fit border border-line bg-paper-raised px-3 py-2 text-xs leading-relaxed text-ink-soft">
            <span className="block font-semibold text-ink">Foto de muestra</span>
            Rugby · imagen de referencia
          </figcaption>
        </figure>
      </section>
      <section className="bg-paper-raised px-4 py-10 sm:px-6 lg:py-16 lg:pr-[calc(2.5rem+var(--gutter))] lg:pl-12">
        <div className="mx-auto max-w-md space-y-6 lg:mx-0">
          {children}
          {footer && <div className="border-t border-line pt-4 text-sm">{footer}</div>}
        </div>
      </section>
    </div>
  );
}
