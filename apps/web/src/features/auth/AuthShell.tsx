import type { ReactNode } from 'react';
import { AUTH_FILL } from '../../config/stock-photos';
import { photosForSlot } from '../site/site-images';
import { useSite } from '../site/use-site';

/**
 * Marco común de ingreso, registro y recuperación: la pared de entrada de la muestra, con una
 * copia colgada y su cartela, y el formulario al lado, sobre papel blanco. La copia es la que el
 * dueño eligió en Panel > Tu web ("Foto de ingreso"); si no eligió ninguna, una de muestra.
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
  const site = useSite();
  const [photo] = photosForSlot(site.isError ? [] : site.data?.images, 'auth', AUTH_FILL);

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
            {photo ? (
              <img
                src={photo.src}
                alt={photo.alt}
                className="aspect-[3/2] w-full bg-paper-sunken object-cover"
                loading="lazy"
                decoding="async"
              />
            ) : (
              <div className="aspect-[3/2] w-full bg-paper-sunken" />
            )}
          </div>
          {photo && (photo.illustrative || photo.label) && (
            <figcaption className="mt-4 w-fit border border-line bg-paper-raised px-3 py-2 text-xs leading-relaxed text-ink-soft">
              {photo.illustrative ? (
                <>
                  <span className="block font-semibold text-ink">Foto de muestra</span>
                  {photo.label} · imagen de referencia
                </>
              ) : (
                <span className="block font-semibold text-ink">{photo.label}</span>
              )}
            </figcaption>
          )}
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
