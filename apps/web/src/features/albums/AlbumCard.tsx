import type { PublicAlbum } from '@app/shared';
import { ArrowRight, Images } from 'lucide-react';
import { Link } from 'react-router';
import { Uncover } from '../../components/motion/Reveal';
import { formatPrice } from '../../lib/money';
import { formatEventDate } from './format';

const count = new Intl.NumberFormat('es-AR');

/** La copia enmarcada: paspartú blanco, filete y sombra del riel; se separa al pasar el mouse. */
const FRAME =
  'block bg-paper-raised p-[clamp(0.6rem,1.6vw,1.1rem)] shadow-[0_14px_30px_-22px_oklch(0_0_0/0.55)] ring-1 ring-line transition-[transform,box-shadow] duration-500 ease-[var(--ease-out-expo)] group-hover:-translate-y-1 group-hover:shadow-[0_26px_44px_-24px_oklch(0_0_0/0.55)]';

/**
 * Un evento colgado en la pared: la portada como copia enmarcada (paspartú blanco, sombra suave
 * del riel) y debajo su cartela (fecha, cantidad y precio por foto). Al entrar en pantalla la copia se descubre de abajo hacia
 * arriba; al pasar el mouse se separa apenas de la pared. `feature` la cuelga más grande.
 */
export function AlbumCard({
  album,
  priority = false,
  feature = false,
  delay = 0,
  uncover = true,
}: {
  album: PublicAlbum;
  priority?: boolean;
  feature?: boolean;
  delay?: number;
  /** false: sin el descubrimiento propio (cuando la tarjeta ya entra con otra animación). */
  uncover?: boolean;
}) {
  const photos =
    album.imageCount > 0
      ? `${count.format(album.imageCount)} ${album.imageCount === 1 ? 'foto' : 'fotos'}`
      : 'Próximamente';

  const cover = (
    <span
      className={`relative block overflow-hidden bg-paper-sunken ${feature ? 'aspect-[3/2]' : 'aspect-[4/3]'}`}
    >
      {album.coverUrl ? (
        <img
          src={album.coverUrl}
          alt=""
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          className="size-full object-cover transition-transform duration-[900ms] ease-[var(--ease-out-expo)] group-hover:scale-[1.03]"
        />
      ) : (
        <span className="flex size-full flex-col items-center justify-center gap-3 text-ink-muted">
          <Images aria-hidden className="size-8" />
          <span className="text-sm">Las fotos se publican después del evento</span>
        </span>
      )}
    </span>
  );

  return (
    <Link to={`/eventos/${album.slug}`} className="group block outline-offset-8">
      {uncover ? (
        <Uncover from="bottom" delay={delay} innerClassName={FRAME}>
          {cover}
        </Uncover>
      ) : (
        <div className={FRAME}>{cover}</div>
      )}
      {/* Cartela: título, fecha y cantidad de fotos, como en la pared de una muestra. */}
      <span className="mt-4 flex items-start justify-between gap-4">
        <span className="min-w-0">
          <span
            className={`block display ${feature ? 'text-[clamp(1.6rem,2.6vw,2.4rem)]' : 'text-xl'} decoration-1 underline-offset-[5px] group-hover:underline`}
          >
            {album.title}
          </span>
          <span className="mt-1.5 flex flex-wrap gap-x-3 text-sm text-ink-soft">
            {album.eventDate && <span>{formatEventDate(album.eventDate)}</span>}
            <span className="tabular-nums">{photos}</span>
            {album.priceCents !== null && album.imageCount > 0 && (
              <span className="font-semibold text-ink tabular-nums">
                Fotos a {formatPrice(album.priceCents, album.currency)}
              </span>
            )}
          </span>
        </span>
        <ArrowRight
          aria-hidden
          className="mt-1 size-5 shrink-0 text-ink-muted transition-transform duration-300 group-hover:translate-x-1 group-hover:text-ink"
        />
      </span>
    </Link>
  );
}
