import { ErrorState, Loading } from '../../components/ui/States';
import { errorMessage } from '../../lib/api-client';
import { DiscountTiersEditor } from './DiscountTiersEditor';
import { imagesForSlot } from './site-images';
import { SiteSlotSection } from './SiteSlotSection';
import { SLOT_INFO, SLOT_ORDER } from './slots';
import { useOwnerSiteImages } from './use-site-admin';

/**
 * Panel > Tu web: el dueño cambia las fotos de cada lugar de la web y los descuentos por
 * cantidad. Arriba, un índice para saltar al lugar que quiere cambiar.
 */
export function OwnerSitePanel() {
  const images = useOwnerSiteImages();
  const items = images.data?.items ?? [];

  return (
    <div className="space-y-16">
      <section aria-labelledby="tu-web" className="space-y-6">
        <div className="max-w-2xl space-y-2">
          <h2 id="tu-web" className="text-[1.6rem] display">
            Las fotos de tu web
          </h2>
          <p className="text-ink-soft">
            Elegí qué fotos se ven en cada lugar del sitio. Los cambios se publican al instante. Si
            dejás un lugar vacío, se ven fotos de muestra.
          </p>
        </div>
        <nav aria-label="Lugares de la web">
          <ul className="flex flex-wrap gap-2">
            {SLOT_ORDER.map((slot) => {
              const used = imagesForSlot(items, slot).length;
              return (
                <li key={slot}>
                  <a
                    href={`#web-${slot}`}
                    className="inline-flex h-9 items-center gap-2 border border-line bg-paper-raised px-3 text-sm font-semibold hover:border-ink"
                  >
                    {SLOT_INFO[slot].title}
                    {images.isSuccess && (
                      <span className="text-xs font-normal text-ink-muted tabular-nums">
                        {used === 0 ? 'de muestra' : used}
                      </span>
                    )}
                  </a>
                </li>
              );
            })}
            <li>
              <a
                href="#web-descuentos"
                className="inline-flex h-9 items-center border border-line bg-paper-raised px-3 text-sm font-semibold hover:border-ink"
              >
                Descuentos
              </a>
            </li>
          </ul>
        </nav>

        {images.isPending ? (
          <Loading label="Cargando las fotos de tu web…" />
        ) : images.isError ? (
          <ErrorState message={errorMessage(images.error)} onRetry={() => void images.refetch()} />
        ) : (
          <div className="space-y-12">
            {SLOT_ORDER.map((slot) => (
              <SiteSlotSection key={slot} slot={slot} images={imagesForSlot(items, slot)} />
            ))}
          </div>
        )}
      </section>

      <section
        id="web-descuentos"
        aria-labelledby="descuentos"
        className="scroll-mt-24 space-y-5 border-t-2 border-ink pt-8"
      >
        <div className="max-w-2xl space-y-2">
          <h2 id="descuentos" className="text-[1.6rem] display">
            Descuentos por cantidad
          </h2>
          <p className="text-ink-soft">
            Premiá a quien lleva varias fotos: desde cierta cantidad, todo el carrito tiene un
            porcentaje menos. Cada escalón pide más fotos y da más descuento que el anterior.
          </p>
        </div>
        <DiscountTiersEditor />
      </section>
    </div>
  );
}
