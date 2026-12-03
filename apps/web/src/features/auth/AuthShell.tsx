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
    // azul sigue a sangre, pero el título y el formulario se alinean con el encabezado.
    // En celular la banda toma solo su alto y el formulario se queda con el resto.
    <div className="grid min-h-[calc(100dvh-4rem)] grid-rows-[auto_1fr] [--gutter:max(0px,calc((100vw-1400px)/2))] lg:grid-cols-[1fr_calc(36rem+var(--gutter))] lg:grid-rows-1">
      <section className="flex flex-col justify-end bg-club px-4 pt-10 pb-8 text-white sm:px-6 lg:pr-10 lg:pb-14 lg:pl-[calc(2.5rem+var(--gutter))]">
        <p
          aria-hidden
          className="hidden text-[clamp(5rem,10vw,9rem)] display text-club-deep lg:block"
        >
          {BRAND_NAME}
        </p>
        <h1 className="mt-4 text-[clamp(3rem,8vw,5.5rem)] display">{title}</h1>
        {intro && <div className="mt-4 max-w-md text-club-ink">{intro}</div>}
      </section>
      <section className="px-4 py-10 sm:px-6 lg:py-16 lg:pr-[calc(2.5rem+var(--gutter))] lg:pl-12">
        <div className="mx-auto max-w-md space-y-6 lg:mx-0">
          {children}
          {footer && <div className="border-t-2 border-ink pt-4 text-sm">{footer}</div>}
        </div>
      </section>
    </div>
  );
}
