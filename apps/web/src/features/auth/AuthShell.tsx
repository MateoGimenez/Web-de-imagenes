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
    <div className="grid min-h-[calc(100dvh-4rem)] lg:grid-cols-[1fr_minmax(28rem,36rem)]">
      <section className="flex flex-col justify-end bg-club px-4 pt-10 pb-8 text-white sm:px-6 lg:px-10 lg:pb-14">
        <p
          aria-hidden
          className="hidden text-[clamp(5rem,10vw,9rem)] display text-club-deep lg:block"
        >
          {BRAND_NAME}
        </p>
        <h1 className="mt-4 text-[clamp(3rem,8vw,5.5rem)] display">{title}</h1>
        {intro && <div className="mt-4 max-w-md text-club-ink">{intro}</div>}
      </section>
      <section className="px-4 py-10 sm:px-6 lg:px-12 lg:py-16">
        <div className="mx-auto max-w-md space-y-6 lg:mx-0">
          {children}
          {footer && <div className="border-t-2 border-ink pt-4 text-sm">{footer}</div>}
        </div>
      </section>
    </div>
  );
}
