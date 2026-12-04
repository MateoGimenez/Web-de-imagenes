import type { PublicAlbum, PublicCreator } from '@app/shared';
import { ArrowDown, MessageCircle } from 'lucide-react';
import { m, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { useMemo, useRef } from 'react';
import { useParams } from 'react-router';
import { CountUp } from '../components/motion/CountUp';
import { Reveal } from '../components/motion/Reveal';
import { buttonClasses } from '../components/ui/button-styles';
import { Container, SectionHeading } from '../components/ui/Layout';
import { ErrorState } from '../components/ui/States';
import { AlbumCard } from '../features/albums/AlbumCard';
import { useAlbums } from '../features/albums/use-albums';
import { GallerySection } from '../features/images/GallerySection';
import { PhotoGridSkeleton } from '../features/images/PhotoGrid';
import { useCreator, useGallery } from '../features/images/use-images';
import { useSite, whatsappLink } from '../features/site/use-site';
import { ApiError, errorMessage } from '../lib/api-client';
import { formatPrice } from '../lib/money';
import { revealItem, stagger, staggerDelay, useEntrance } from '../lib/motion';
import { NotFoundPage } from './NotFoundPage';

const count = new Intl.NumberFormat('es-AR');

/**
 * Perfil público: la presentación del fotógrafo. Portada colgada, quién es y cómo contratarlo,
 * sus eventos (con el precio por foto) y todas sus copias.
 */
export function CreatorProfilePage() {
  const { handle = '' } = useParams();
  const creator = useCreator(handle);
  // La galería y los eventos se piden en paralelo con el perfil (no recién cuando llega).
  const gallery = useGallery(handle);
  const albums = useAlbums();
  const site = useSite().data;

  const events = useMemo(
    () => (albums.data?.items ?? []).filter((album) => album.creatorHandle === handle),
    [albums.data, handle],
  );

  if (creator.isPending) return <ProfileSkeleton />;
  if (creator.error instanceof ApiError && creator.error.status === 404) return <NotFoundPage />;
  if (creator.isError) {
    return (
      <Container className="py-12">
        <ErrorState message={errorMessage(creator.error)} onRetry={() => void creator.refetch()} />
      </Container>
    );
  }

  const profile = creator.data.creator;
  // El WhatsApp del sitio es el del fotógrafo de la casa: solo se ofrece en su perfil.
  const whatsapp =
    site?.whatsappNumber && (site.photographerHandle === null || site.photographerHandle === handle)
      ? site.whatsappNumber
      : null;
  const hireLink = whatsapp
    ? whatsappLink(
        whatsapp,
        `Hola ${profile.displayName}! Quiero consultar por la cobertura de un evento.`,
      )
    : null;

  return (
    <>
      <title>{`${profile.displayName} (@${profile.handle})`}</title>
      <Cover profile={profile} eventCount={events.length} hireLink={hireLink} />

      {events.length > 0 && (
        <Container className="mt-16 space-y-10">
          <span id="eventos" className="block scroll-mt-24" />
          <Reveal>
            <SectionHeading
              aside={
                <span className="tabular-nums">
                  {events.length === 1 ? '1 evento' : `${count.format(events.length)} eventos`}
                </span>
              }
            >
              Eventos
            </SectionHeading>
          </Reveal>
          <ul aria-label="Eventos" className="grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((album, index) => (
              <li key={album.id}>
                <AlbumCard album={album} delay={staggerDelay(index % 3, 0.08)} />
                <EventPrice album={album} />
              </li>
            ))}
          </ul>
        </Container>
      )}

      <Container className="mt-20 space-y-10">
        <Reveal>
          <SectionHeading
            aside={
              <span className="tabular-nums">
                {profile.imageCount === 1 ? '1 foto' : `${count.format(profile.imageCount)} fotos`}
              </span>
            }
          >
            Fotos
          </SectionHeading>
        </Reveal>
        <GallerySection
          gallery={gallery}
          total={profile.imageCount}
          label="Fotos del fotógrafo"
          emptyText="Cuando el fotógrafo publique fotos, van a aparecer acá."
        />
      </Container>

      {hireLink && <HireBand name={profile.displayName} href={hireLink} />}
    </>
  );
}

/** Debajo de la cartela del evento: cuánto sale cada foto. */
function EventPrice({ album }: { album: PublicAlbum }) {
  if (album.priceCents === null || album.imageCount === 0) return null;
  return (
    <p className="mt-2 text-sm text-ink-soft">
      <span className="font-semibold text-ink tabular-nums">
        {formatPrice(album.priceCents, album.currency)}
      </span>{' '}
      por foto
    </p>
  );
}

/**
 * Mientras carga el perfil: la misma geometría que la tapa y la grilla, así el pie de página
 * no aparece arriba para después saltar hacia abajo (CLS).
 */
function ProfileSkeleton() {
  return (
    <div role="status" aria-label="Cargando perfil">
      <div className="border-b border-rule bg-wall">
        <Container className="pt-8 sm:pt-10">
          <div className="border border-line bg-paper-raised p-2 sm:p-3">
            <div className="aspect-[2/1] max-h-[46vh] w-full animate-pulse bg-paper-sunken sm:aspect-[3/1]" />
          </div>
        </Container>
        <Container className="pt-8 pb-10 sm:pt-10">
          <div className="h-[clamp(2.25rem,5.5vw,4rem)] w-2/3 max-w-xl bg-paper-sunken" />
          <div className="mt-3 h-6 w-48 bg-paper-sunken" />
          <div className="mt-6 h-11 w-56 bg-paper-sunken" />
        </Container>
      </div>
      <Container className="mt-16 space-y-6">
        <div className="h-14 border-b border-line" />
        <PhotoGridSkeleton />
      </Container>
    </div>
  );
}

function Cover({
  profile,
  eventCount,
  hireLink,
}: {
  profile: PublicCreator;
  eventCount: number;
  hireLink: string | null;
}) {
  const initial = useEntrance();
  return (
    <header className="border-b border-rule bg-wall">
      {profile.coverUrl && <ParallaxCover src={profile.coverUrl} />}
      {/* La tapa se arma en orden: avatar, nombre, datos, bio y cómo contratar. */}
      <m.div variants={stagger(0.08)} initial={initial} animate="visible">
        <Container className="grid gap-8 pt-8 pb-10 sm:pt-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-end lg:gap-14">
          <div className="flex min-w-0 flex-col gap-6 sm:flex-row sm:items-end sm:gap-8">
            {profile.avatarUrl && (
              <m.img
                variants={revealItem}
                src={profile.avatarUrl}
                alt=""
                className="size-24 shrink-0 border border-line bg-paper-raised object-cover p-1 shadow-[0_12px_24px_-16px_oklch(0_0_0/0.5)] sm:size-32 sm:p-1.5"
              />
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-[0.14em] text-ink-muted uppercase">
                Fotógrafo
              </p>
              {/* El nombre se pinta de entrada, sin animar: suele ser el elemento más grande de
                  la carga (LCP). Después entran los datos y la bio. */}
              <h1 className="mt-2 text-[clamp(2.25rem,5.5vw,4rem)] display break-words">
                {profile.displayName}
              </h1>
              <m.p
                variants={revealItem}
                className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-semibold text-ink-soft"
              >
                <span className="min-w-0 break-all">@{profile.handle}</span>
                <span>
                  <CountUp
                    value={profile.imageCount}
                    format={(n) => count.format(n)}
                    className="text-ink tabular-nums"
                  />{' '}
                  {profile.imageCount === 1 ? 'foto' : 'fotos'}
                </span>
                {eventCount > 0 && (
                  <span>
                    <span className="text-ink tabular-nums">{count.format(eventCount)}</span>{' '}
                    {eventCount === 1 ? 'evento' : 'eventos'}
                  </span>
                )}
              </m.p>
            </div>
          </div>
          <m.div variants={revealItem} className="min-w-0 space-y-6">
            {profile.bio && (
              <p className="max-w-prose [overflow-wrap:anywhere] whitespace-pre-line text-ink-soft">
                {profile.bio}
              </p>
            )}
            {(hireLink !== null || eventCount > 0) && (
              <div className="flex flex-wrap gap-3">
                {hireLink && (
                  <a
                    href={hireLink}
                    target="_blank"
                    rel="noreferrer"
                    className={buttonClasses('primary', 'md')}
                  >
                    <MessageCircle aria-hidden className="size-4" />
                    Contratar cobertura
                  </a>
                )}
                {eventCount > 0 && (
                  <a href="#eventos" className={buttonClasses('outline', 'md')}>
                    <ArrowDown aria-hidden className="size-4" />
                    Buscar mis fotos
                  </a>
                )}
              </div>
            )}
          </m.div>
        </Container>
      </m.div>
    </header>
  );
}

/**
 * Portada colgada como copia enmarcada, con parallax sutil adentro del marco: la foto baja más
 * lento que la página al scrollear (agrandada un poco para no mostrar el borde).
 */
function ParallaxCover({ src }: { src: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], ['0%', '18%']);
  return (
    <Container className="pt-8 sm:pt-10">
      <div className="border border-line bg-paper-raised p-2 shadow-[0_30px_50px_-32px_oklch(0_0_0/0.5)] sm:p-3">
        <div
          ref={ref}
          className="aspect-[2/1] max-h-[46vh] w-full overflow-hidden bg-paper-sunken sm:aspect-[3/1]"
        >
          <m.img
            src={src}
            alt=""
            // Es el elemento más grande de la carga del perfil (LCP): se pide primero.
            fetchPriority="high"
            style={reduced ? {} : { y, scale: 1.12 }}
            className="size-full origin-top object-cover"
          />
        </div>
      </div>
    </Container>
  );
}

/** Cierre de la página: el pedido de cobertura, para quien llegó hasta el final. */
function HireBand({ name, href }: { name: string; href: string }) {
  return (
    <section aria-labelledby="contratar" className="mt-24 border-t border-rule bg-wall">
      <Container className="flex flex-col gap-8 py-16 sm:py-20 lg:flex-row lg:items-end lg:justify-between">
        <Reveal className="max-w-2xl">
          <h2 id="contratar" className="text-[clamp(2rem,4.5vw,3.25rem)] display">
            ¿Tenés un evento?
          </h2>
          <p className="mt-4 text-ink-soft">
            Escribile a {name} por WhatsApp con la fecha y el lugar. Te responde con disponibilidad
            y presupuesto, y después del evento las fotos se publican acá.
          </p>
        </Reveal>
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className={buttonClasses('primary', 'lg', 'self-start lg:self-auto')}
        >
          <MessageCircle aria-hidden className="size-5" />
          Contratar cobertura
        </a>
      </Container>
    </section>
  );
}
