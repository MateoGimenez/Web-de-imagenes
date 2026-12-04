import type { ReactNode } from 'react';
import { BRAND_NAME } from '../../config/brand';

/**
 * Marco común de ingreso, registro y recuperación: la banda azul con el título
 * y el formulario sobre papel.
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
    // --gutter: lo que sobra a cada lado del contenedor de 1400 px en pantallas anchas. La banda
    // sigue a sangre, pero el título y el formulario se alinean con el encabezado.
    // En celular la banda toma solo su alto y el formulario se queda con el resto.
    <div className="grid min-h-[calc(100dvh-4rem)] grid-rows-[auto_1fr] [--gutter:max(0px,calc((100vw-1400px)/2))] lg:grid-cols-[1fr_calc(36rem+var(--gutter))] lg:grid-rows-1">
      <section className="relative isolate flex flex-col justify-end overflow-hidden border-b border-rule px-4 pt-10 pb-8 bg-aurora sm:px-6 lg:border-r lg:border-b-0 lg:pr-10 lg:pb-14 lg:pl-[calc(2.5rem+var(--gutter))]">
        <div aria-hidden className="absolute inset-0 -z-10 bg-tech-grid" />
        <p
          aria-hidden
          className="hidden text-[clamp(3.5rem,7vw,6rem)] display text-club-soft lg:block"
        >
          {BRAND_NAME}
        </p>
        <h1 className="mt-4 text-[clamp(2.4rem,6vw,4.5rem)] display">{title}</h1>
        {intro && <div className="mt-4 max-w-md text-ink-soft">{intro}</div>}
      </section>
      <section className="px-4 py-10 sm:px-6 lg:py-16 lg:pr-[calc(2.5rem+var(--gutter))] lg:pl-12">
        <div className="mx-auto max-w-md space-y-6 lg:mx-0">
          {children}
          {footer && <div className="border-t border-line pt-4 text-sm">{footer}</div>}
        </div>
      </section>
    </div>
  );
}
