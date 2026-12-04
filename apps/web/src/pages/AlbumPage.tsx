import type { PublicAlbum } from '@app/shared';
import { ArrowLeft, CalendarDays, Images, MessageCircle } from 'lucide-react';
import { m, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { useRef } from 'react';
import { Link, useParams } from 'react-router';
import { CountUp } from '../components/motion/CountUp';
import { Reveal } from '../components/motion/Reveal';
import { buttonClasses } from '../components/ui/button-styles';
import { Container, SectionHeading } from '../components/ui/Layout';
import { ErrorState } from '../components/ui/States';
import { AccessMark } from '../components/ui/Ticket';
import { formatEventDate } from '../features/albums/format';
import { useAlbum, useAlbumImages } from '../features/albums/use-albums';
import { GallerySection } from '../features/images/GallerySection';
import { PhotoGridSkeleton } from '../features/images/PhotoGrid';
import { useSite, whatsappLink } from '../features/site/use-site';
import { ApiError, errorMessage } from '../lib/api-client';
import { revealItem, stagger, useEntrance } from '../lib/motion';
import { NotFoundPage } from './NotFoundPage';

/** Un evento: su tapa y todas sus fotos, con visor y desbloqueo. */
export function AlbumPage() {
  const { slug = '' } = useParams();
  const album = useAlbum(slug);
  // Las fotos se piden en paralelo con los datos del álbum.
  const gallery = useAlbumImages(slug);

  if (album.isPending) return <AlbumSkeleton />;
  if (album.error instanceof ApiError && album.error.status === 404) return <NotFoundPage />;
  if (album.isError) {
    return (
      <Container className="py-12">
        <ErrorState message={errorMessage(album.error)} onRetry={() => void album.refetch()} />
      </Container>
    );
  }

  const data = album.data.album;
  return (
    <>
      <title>{data.title}</title>
      <AlbumCover album={data} />
      <Container className="mt-16 space-y-10">
        <Reveal>
          <SectionHeading aside={<Legend priceCents={data.priceCents} />}>Fotos</SectionHeading>
        </Reveal>
        <GallerySection
          gallery={gallery}
          total={data.imageCount}
          label={`Fotos de ${data.title}`}
          emptyText="Las fotos de este evento se están subiendo. Volvé en un rato."
        />
      </Container>
    </>
  );
}

const count = new Intl.NumberFormat('es-AR');

/**
 * El vinilo de entrada de la sala: título del evento, fecha y cantidad de fotos sobre la pared
 * iluminada; a la derecha, la portada colgada como la copia principal de la muestra.
 */
function AlbumCover({ album }: { album: PublicAlbum }) {
  const initial = useEntrance();
  const site = useSite().data;
  return (
    <header className="relative isolate overflow-hidden border-b border-rule bg-wall">
      <Container className="grid items-center gap-10 pt-10 pb-14 sm:pt-14 md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] md:gap-14 lg:pb-20">
        <div className="min-w-0">
          <Link
            to="/#eventos"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft underline-offset-4 hover:text-ink hover:underline"
          >
            <ArrowLeft aria-hidden className="size-4" />
            Todos los eventos
          </Link>
          {/* El título se pinta de entrada (LCP); los datos entran después. */}
          <m.div variants={stagger(0.08, 0.05)} initial={initial} animate="visible">
            <h1 className="mt-6 text-[clamp(2.4rem,5.6vw,4.25rem)] display [overflow-wrap:anywhere]">
              {album.title}
            </h1>
            <m.ul
              variants={revealItem}
              className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-4 text-sm font-semibold text-ink-soft"
            >
              {album.eventDate && (
                <li className="flex items-center gap-2">
                  <CalendarDays aria-hidden className="size-4 text-ink-muted" />
                  {formatEventDate(album.eventDate)}
                </li>
              )}
              <li className="flex items-center gap-2">
                <Images aria-hidden className="size-4 text-ink-muted" />
                <span>
                  <CountUp
                    value={album.imageCount}
                    format={(n) => count.format(n)}
                    className="text-ink tabular-nums"
                  />{' '}
                  {album.imageCount === 1 ? 'foto' : 'fotos'}
                </span>
              </li>
            </m.ul>
            {album.description && (
              <m.p
                variants={revealItem}
                className="mt-5 max-w-prose [overflow-wrap:anywhere] whitespace-pre-line text-ink-soft"
              >
                {album.description}
              </m.p>
            )}
            {site?.whatsappNumber && (
              <m.div variants={revealItem} className="mt-8">
                <a
                  href={whatsappLink(
                    site.whatsappNumber,
                    `Hola! Tengo una consulta sobre las fotos de "${album.title}".`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonClasses('outline', 'md')}
                >
                  <MessageCircle aria-hidden className="size-4" />
                  ¿No encontrás tu foto? Escribinos
                </a>
              </m.div>
            )}
          </m.div>
        </div>
        {album.coverUrl && <HungCover src={album.coverUrl} />}
      </Container>
    </header>
  );
}

/**
 * La portada colgada: copia con marco blanco y sombra de riel. Al scrollear sube apenas más
 * lento que la página (está "más lejos" que el texto). Es decorativa: el título ya nombra el evento.
 */
function HungCover({ src }: { src: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], ['-4%', '6%']);
  return (
    <m.div
      ref={ref}
      aria-hidden
      style={reduced ? {} : { y }}
      className="border border-line bg-paper-raised p-2.5 shadow-[0_30px_50px_-30px_oklch(0_0_0/0.55)] sm:p-4"
    >
      <img
        src={src}
        alt=""
        fetchPriority="high"
        className="aspect-[3/2] w-full bg-paper-sunken object-cover"
      />
    </m.div>
  );
}

function Legend({ priceCents }: { priceCents: number | null }) {
  return (
    <ul aria-label="Referencias" className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <li className="flex items-center gap-2">
        <AccessMark access="free" priceCents={null} size="sm" /> se ve completa
      </li>
      {priceCents !== null && (
        <li className="flex items-center gap-2">
          <AccessMark access="locked" priceCents={priceCents} size="sm" /> precio por foto
        </li>
      )}
      <li className="flex items-center gap-2">
        <AccessMark access="unlocked" priceCents={null} size="sm" /> ya la tenés
      </li>
    </ul>
  );
}

/** Mientras carga: la misma geometría que la tapa y la grilla (sin saltos de layout). */
function AlbumSkeleton() {
  return (
    <div role="status" aria-label="Cargando evento">
      <div className="border-b border-rule bg-wall">
        <Container className="grid items-center gap-10 pt-10 pb-14 sm:pt-14 md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] md:gap-14 lg:pb-20">
          <div>
            <div className="h-5 w-36 bg-paper-sunken" />
            <div className="mt-6 h-[clamp(2.4rem,5.6vw,4.25rem)] w-4/5 bg-paper-sunken" />
            <div className="mt-6 h-px bg-line" />
            <div className="mt-4 h-5 w-56 bg-paper-sunken" />
          </div>
          <div className="border border-line bg-paper-raised p-2.5 sm:p-4">
            <div className="aspect-[3/2] bg-paper-sunken" />
          </div>
        </Container>
      </div>
      <Container className="mt-14 space-y-10">
        <div className="h-14 border-b border-line" />
        <PhotoGridSkeleton />
      </Container>
    </div>
  );
}
