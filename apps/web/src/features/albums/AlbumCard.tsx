import type { PublicAlbum } from '@app/shared';
import { ArrowUpRight, Images } from 'lucide-react';
import { m, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import type { PointerEvent } from 'react';
import { Link } from 'react-router';
import { formatEventDate } from './format';

const MotionLink = m.create(Link);
const TILT_DEG = 7;
const SPRING = { stiffness: 220, damping: 22, mass: 0.6 };

/**
 * Tarjeta de un evento que se inclina en 3D hacia el puntero (solo transform). Con reduced
 * motion o en pantallas táctiles no se inclina: el puntero no "flota" sobre la tarjeta.
 */
export function AlbumCard({ album, priority = false }: { album: PublicAlbum; priority?: boolean }) {
  const reduced = useReducedMotion();
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const rotateY = useSpring(useTransform(px, [0, 1], [-TILT_DEG, TILT_DEG]), SPRING);
  const rotateX = useSpring(useTransform(py, [0, 1], [TILT_DEG, -TILT_DEG]), SPRING);

  function track(event: PointerEvent<HTMLAnchorElement>) {
    if (reduced || event.pointerType !== 'mouse') return;
    const rect = event.currentTarget.getBoundingClientRect();
    px.set((event.clientX - rect.left) / rect.width);
    py.set((event.clientY - rect.top) / rect.height);
  }
  function reset() {
    px.set(0.5);
    py.set(0.5);
  }

  const count = `${String(album.imageCount)} ${album.imageCount === 1 ? 'foto' : 'fotos'}`;

  return (
    <MotionLink
      to={`/eventos/${album.slug}`}
      onPointerMove={track}
      onPointerLeave={reset}
      style={reduced ? {} : { rotateX, rotateY, transformPerspective: 900 }}
      className="group block rounded-card outline-offset-4"
    >
      <span className="relative block aspect-[4/3] overflow-hidden rounded-card border border-line bg-paper-sunken transition-[border-color,box-shadow] duration-300 group-hover:border-neon group-hover:shadow-[0_18px_40px_-18px_var(--color-club)]">
        {album.coverUrl ? (
          <img
            src={album.coverUrl}
            alt=""
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            className="size-full object-cover transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-[1.05]"
          />
        ) : (
          <span className="grid size-full place-items-center text-ink-muted">
            <Images aria-hidden className="size-10" />
          </span>
        )}
        <span className="absolute top-3 right-3 grid size-10 place-items-center rounded-full bg-night/70 text-ink opacity-0 transition-opacity duration-300 group-hover:opacity-100">
          <ArrowUpRight aria-hidden className="size-5" />
        </span>
      </span>
      <span className="mt-4 block min-w-0">
        <span className="block truncate text-2xl display leading-tight group-hover:text-neon">
          {album.title}
        </span>
        <span className="mt-1.5 flex flex-wrap gap-x-3 text-sm text-ink-soft">
          {album.eventDate && <span>{formatEventDate(album.eventDate)}</span>}
          <span className="tabular-nums">{album.imageCount > 0 ? count : 'Próximamente'}</span>
        </span>
      </span>
    </MotionLink>
  );
}
