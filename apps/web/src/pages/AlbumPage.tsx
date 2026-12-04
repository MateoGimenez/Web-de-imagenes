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
      <Container className="mt-12 space-y-8">
        <Reveal>
          <SectionHeading aside={<Legend />}>Fotos</SectionHeading>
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

function AlbumCover({ album }: { album: PublicAlbum }) {
  const initial = useEntrance();
  const site = useSite().data;
  return (
    <header className="relative isolate overflow-hidden border-b border-rule">
      {album.coverUrl && <ParallaxBackdrop src={album.coverUrl} />}
      <Container className="relative pt-10 pb-12 sm:pt-14 sm:pb-16">
        <Link
          to="/#eventos"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-neon"
        >
          <ArrowLeft aria-hidden className="size-4" />
          Todos los eventos
        </Link>
        {/* El título se pinta de entrada (LCP); los datos entran después. */}
        <m.div variants={stagger(0.08, 0.05)} initial={initial} animate="visible">
          <h1 className="mt-6 max-w-4xl text-[clamp(2.4rem,7vw,4.75rem)] display break-words">
            {album.title}
          </h1>
          <m.ul
            variants={revealItem}
            className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 font-semibold text-ink-soft"
          >
            {album.eventDate && (
              <li className="flex items-center gap-2">
                <CalendarDays aria-hidden className="size-4 text-neon" />
                {formatEventDate(album.eventDate)}
              </li>
            )}
            <li className="flex items-center gap-2">
              <Images aria-hidden className="size-4 text-neon" />
              <span>
                <CountUp
                  value={album.imageCount}
                  format={(n) => count.format(n)}
                  className="numeral text-ink"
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
            <m.div variants={revealItem} className="mt-7">
              <a
                href={whatsappLink(
                  site.whatsappNumber,
                  `Hola! Tengo una consulta sobre las fotos de "${album.title}".`,
                )}
                target="_blank"
                rel="noreferrer"
                className={buttonClasses('outline', 'sm')}
              >
                <MessageCircle aria-hidden className="size-4" />
                ¿No encontrás tu foto? Escribinos
              </a>
            </m.div>
          )}
        </m.div>
      </Container>
    </header>
  );
}

/**
 * La portada del evento de fondo, oscurecida, con un parallax sutil al scrollear.
 * Es decorativa: el texto va encima sobre un velo que asegura el contraste.
 */
function ParallaxBackdrop({ src }: { src: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], ['0%', '20%']);
  return (
    <div ref={ref} aria-hidden className="absolute inset-0 -z-10">
      <m.img
        src={src}
        alt=""
        fetchPriority="high"
        style={reduced ? {} : { y, scale: 1.15 }}
        className="size-full origin-top object-cover opacity-45"
      />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,oklch(0.145_0.012_265/0.55),var(--color-paper)_92%)]" />
    </div>
  );
}

function Legend() {
  return (
    <ul aria-label="Referencias" className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <li className="flex items-center gap-2">
        <AccessMark access="free" priceCoins={null} size="sm" /> se ve completa
      </li>
      <li className="flex items-center gap-2">
        <AccessMark access="locked" priceCoins={25} size="sm" /> precio para desbloquear
      </li>
      <li className="flex items-center gap-2">
        <AccessMark access="unlocked" priceCoins={null} size="sm" /> ya la tenés
      </li>
    </ul>
  );
}

/** Mientras carga: la misma geometría que la tapa y la grilla (sin saltos de layout). */
function AlbumSkeleton() {
  return (
    <div role="status" aria-label="Cargando evento">
      <div className="border-b border-rule">
        <Container className="pt-10 pb-12 sm:pt-14 sm:pb-16">
          <div className="h-5 w-36 rounded bg-paper-sunken" />
          <div className="mt-6 h-[clamp(2.4rem,7vw,4.75rem)] w-2/3 max-w-2xl rounded bg-paper-sunken" />
          <div className="mt-5 h-6 w-64 rounded bg-paper-sunken" />
        </Container>
      </div>
      <Container className="mt-12 space-y-8">
        <div className="h-14 border-b border-line" />
        <PhotoGridSkeleton />
      </Container>
    </div>
  );
}
