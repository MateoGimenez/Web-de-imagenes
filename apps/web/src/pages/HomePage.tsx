import type { PublicAlbum, SiteImage } from '@app/shared';
import { ArrowDown, ArrowRight, MessageCircle, Search } from 'lucide-react';
import {
  m,
  type MotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import {
  Component,
  lazy,
  type ReactNode,
  type SubmitEvent,
  Suspense,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Reveal, Uncover } from '../components/motion/Reveal';
import { ScrollBlur } from '../components/motion/ScrollBlur';
import { ButtonLink } from '../components/ui/Button';
import { buttonClasses } from '../components/ui/button-styles';
import { Container, SectionHeading } from '../components/ui/Layout';
import { EmptyState, ErrorState } from '../components/ui/States';
import { BRAND_NAME } from '../config/brand';
import { COVERAGE_FILL, SPORTS, WALL_FILL } from '../config/stock-photos';
import { AlbumCard } from '../features/albums/AlbumCard';
import { formatEventDate } from '../features/albums/format';
import { useAlbums } from '../features/albums/use-albums';
import type { WallPrint } from '../features/home/GalleryWalk';
import { HowToBuySteps } from '../features/home/HowToBuySteps';
import { sortedTiers, tierLabel, tiersSentence } from '../features/site/discounts';
import { imagesForSlot, photosForSlot, type ShownPhoto } from '../features/site/site-images';
import { useSite, whatsappLink } from '../features/site/use-site';
import { errorMessage } from '../lib/api-client';
import { DURATION, EASE_OUT, revealItem, useEntrance } from '../lib/motion';
import { useTheme } from '../lib/theme';

// La sala 3D (three.js) se baja aparte y después del texto: no frena la primera pintura.
const GalleryWalk = lazy(() => import('../features/home/GalleryWalk'));

/** Copias mínimas en la pared: si hay menos eventos, se completa con fotos ilustrativas. */
const MIN_PRINTS = 6;
const count = new Intl.NumberFormat('es-AR');

export function HomePage() {
  const location = useLocation();
  const albumsLoaded = useAlbums().isSuccess;

  // Los enlaces "/#sala" llevan a su sección cuando la lista ya cargó (si no, el scroll queda corto).
  useEffect(() => {
    const id = location.hash.slice(1);
    if (id && albumsLoaded) document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  }, [location.hash, albumsLoaded]);

  return (
    <>
      <title>{`${BRAND_NAME}: fotos de tus partidos y eventos`}</title>
      <GalleryHero />
      <Events />
      <Coverage />
      <HowToBuy />
    </>
  );
}

/* ───────────────────────── La muestra (hero 3D) ───────────────────────── */

/**
 * Las copias de la pared: primero las fotos que el dueño eligió para la galería (Panel > Tu web),
 * después las portadas de los eventos. Si el dueño todavía no eligió ninguna, se completa con
 * fotos ilustrativas hasta MIN_PRINTS (mientras /api/site carga, no se completa: así no aparece
 * una foto de muestra que después cambia).
 */
function usePrints(albums: PublicAlbum[], siteImages: SiteImage[] | undefined): WallPrint[] {
  return useMemo(() => {
    const curated: WallPrint[] = imagesForSlot(siteImages ?? [], 'wall').map((image) => ({
      key: image.id,
      url: image.url,
      title: image.label ?? BRAND_NAME,
      meta: 'De la muestra',
      href: '/#servicios',
    }));
    const events: WallPrint[] = albums
      .filter((album) => album.coverUrl)
      .map((album) => ({
        key: album.id,
        url: album.coverUrl,
        title: album.title,
        meta: [
          album.eventDate && formatEventDate(album.eventDate),
          album.imageCount > 0 ? `${count.format(album.imageCount)} fotos` : 'Próximamente',
        ]
          .filter(Boolean)
          .join(' · '),
        href: `/eventos/${album.slug}`,
      }));
    const own = [...curated, ...events];
    const missing = siteImages === undefined || curated.length > 0 ? 0 : MIN_PRINTS - own.length;
    const fill = WALL_FILL.slice(0, Math.max(0, missing)).map((photo, i): WallPrint => ({
      key: `stock-${String(i)}`,
      url: photo.src,
      title: photo.sport,
      meta: 'Foto ilustrativa',
      href: '/#servicios',
    }));
    return [...own, ...fill];
  }, [albums, siteImages]);
}

/**
 * Primera pantalla: la sala queda fija mientras la cámara camina por la galería con el scroll.
 * El texto y el buscador de eventos están siempre a mano a la izquierda; abajo a la derecha, la
 * cartela de la copia en foco (el mismo contenido de la escena, accesible).
 */
function GalleryHero() {
  const albums = useAlbums().data?.items ?? [];
  const site = useSite();
  // Si /api/site falla, la pared igual se arma (con las fotos de muestra).
  const siteImages = site.isError ? [] : site.data?.images;
  const prints = usePrints(albums, siteImages);
  const reduced = useReducedMotion() ?? false;
  const theme = useTheme();
  const navigate = useNavigate();
  const track = useRef<HTMLElement>(null);
  const [focus, setFocus] = useState(0);
  const { scrollYProgress } = useScroll({ target: track, offset: ['start start', 'end end'] });
  const current = prints[focus];

  // Un tramo de scroll por copia: la caminata dura lo que la pared.
  const height = reduced
    ? undefined
    : `calc(100svh + ${String(Math.max(prints.length - 1, 1) * 38)}svh)`;

  return (
    <section ref={track} aria-labelledby="muestra-titulo" style={{ height }} className="relative">
      <div className="sticky top-26 h-[calc(100svh-6.5rem)] min-h-[34rem] overflow-hidden bg-paper md:top-16 md:h-[calc(100svh-4rem)]">
        <div className="absolute inset-0">
          <SceneBoundary>
            <Suspense fallback={<WallFallback />}>
              <GalleryWalk
                prints={prints}
                progress={scrollYProgress}
                reduced={reduced}
                dark={theme === 'dark'}
                onFocus={setFocus}
                onSelect={(href) => void navigate(href)}
              />
            </Suspense>
          </SceneBoundary>
        </div>
        {/* Velo de pared detrás del texto: legible sobre cualquier copia. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,var(--color-paper)_46%,transparent_62%)] lg:bg-[linear-gradient(90deg,var(--color-paper)_30%,color-mix(in_oklch,var(--color-paper)_60%,transparent)_44%,transparent_60%)]"
        />
        <Container className="pointer-events-none relative flex h-full flex-col justify-between py-8 sm:py-12">
          <HeroCopy />
          <m.div
            initial={reduced ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: DURATION.focal, ease: EASE_OUT, delay: 0.9 }}
            className="flex items-end justify-between gap-6"
          >
            {!reduced && <WalkHint progress={scrollYProgress} total={prints.length} />}
            {current && <FocusCartela print={current} index={focus} total={prints.length} />}
          </m.div>
        </Container>
      </div>
    </section>
  );
}

/**
 * La bajada, el buscador y el enlace entran en fila cuando el titular ya está subiendo (la
 * entrada de la página puede pasar el tope de escalonado general: es una sola vez).
 */
const HERO_SEQUENCE = {
  hidden: {},
  visible: { transition: { delayChildren: (i: number) => 0.45 + i * 0.1 } },
};

function HeroCopy() {
  const initial = useEntrance();
  return (
    <m.div
      variants={HERO_SEQUENCE}
      initial={initial}
      animate="visible"
      className="pointer-events-auto max-w-[34rem]"
    >
      {/*
        El titular sube palabra por palabra desde detrás de un filo, como un vinilo que se pega en
        la pared (solo transform: sigue opaco y cuenta como LCP). Después entran la bajada y el buscador.
      */}
      <h1 id="muestra-titulo" className="text-[clamp(2.6rem,6vw,5.25rem)] display">
        <RisingWords text="Cada evento, una muestra." />
      </h1>
      <m.p
        variants={revealItem}
        className="mt-5 max-w-[30rem] text-lg leading-relaxed text-ink-soft"
      >
        Recorré la galería de tu partido, mirá todas las fotos gratis y llevate las tuyas en calidad
        original.
      </m.p>
      <m.div variants={revealItem} className="mt-8">
        <EventSearch />
      </m.div>
      <m.p variants={revealItem} className="mt-5 text-sm text-ink-soft">
        ¿Organizás un partido o un torneo?{' '}
        <Link to="/#servicios" className="font-semibold text-ink underline underline-offset-4">
          Contratá la cobertura
        </Link>
      </m.p>
    </m.div>
  );
}

/** Cada palabra sube desde abajo de su propia línea (máscara), escalonada. */
function RisingWords({ text }: { text: string }) {
  const initial = useEntrance();
  const words = text.split(' ');
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {words.map((word, i) => (
          <span key={i} className="inline-block overflow-hidden pb-[0.08em] align-bottom">
            <m.span
              className="inline-block"
              initial={initial === false ? false : { y: '105%', rotate: 4 }}
              animate={{ y: 0, rotate: 0 }}
              transition={{ duration: 0.9, ease: EASE_OUT, delay: 0.1 + i * 0.08 }}
            >
              {word}
            </m.span>
            {i < words.length - 1 && '\u00a0'}
          </span>
        ))}
      </span>
    </>
  );
}

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Buscador de eventos: filtra mientras escribís y muestra hasta cinco coincidencias como
 * enlaces. Enter abre la primera; sin coincidencias, lleva a la lista completa.
 */
function EventSearch() {
  const albums = useAlbums().data?.items ?? [];
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const inputId = useId();
  const resultsId = useId();
  const term = normalize(q.trim());
  const matches = term
    ? albums
        .filter((a) => normalize(`${a.title} ${a.description ?? ''}`).includes(term))
        .slice(0, 5)
    : [];

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const first = matches[0];
    void navigate(first ? `/eventos/${first.slug}` : '/#eventos');
  }

  return (
    <form role="search" onSubmit={onSubmit} className="relative">
      <label htmlFor={inputId} className="sr-only">
        Buscá tu evento
      </label>
      <div className="flex h-14 border border-ink bg-paper-raised shadow-[0_10px_24px_-18px_oklch(0_0_0/0.5)]">
        <Search aria-hidden className="ml-4 size-5 self-center text-ink-muted" />
        <input
          id={inputId}
          type="search"
          value={q}
          onChange={(event) => {
            setQ(event.target.value);
          }}
          placeholder="Club, torneo o fecha"
          autoComplete="off"
          aria-describedby={term ? resultsId : undefined}
          className="min-w-0 flex-1 bg-transparent px-3 text-base text-ink placeholder:text-ink-muted focus:outline-none"
        />
        <button
          type="submit"
          className="bg-club px-5 font-semibold text-paper-raised hover:bg-club-deep sm:px-7"
        >
          Buscar
        </button>
      </div>
      {term && (
        <div
          id={resultsId}
          className="absolute inset-x-0 top-full z-10 border border-t-0 border-ink bg-paper-raised shadow-[0_18px_34px_-20px_oklch(0_0_0/0.5)]"
        >
          {matches.length > 0 ? (
            <ul>
              {matches.map((album) => (
                <li key={album.id}>
                  <Link
                    to={`/eventos/${album.slug}`}
                    className="flex items-baseline justify-between gap-4 px-4 py-3 hover:bg-paper-sunken"
                  >
                    <span className="truncate font-semibold">{album.title}</span>
                    {album.eventDate && (
                      <span className="shrink-0 text-sm text-ink-soft">
                        {formatEventDate(album.eventDate)}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-3 text-sm text-ink-soft">
              No encontramos “{q.trim()}”. Probá con el club o la fecha.
            </p>
          )}
        </div>
      )}
    </form>
  );
}

/** La cartela de la copia en foco: título, datos y el enlace a su sala. */
function FocusCartela({ print, index, total }: { print: WallPrint; index: number; total: number }) {
  return (
    <m.div
      key={print.key}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DURATION.base, ease: EASE_OUT }}
      className="pointer-events-auto ml-auto w-[min(78%,20rem)] border border-line bg-paper-raised p-3 shadow-[0_14px_30px_-22px_oklch(0_0_0/0.6)] sm:p-4"
    >
      <p className="text-xs text-ink-muted tabular-nums">
        {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
      </p>
      <p className="mt-1 text-lg leading-snug font-semibold">{print.title}</p>
      <p className="mt-1 text-sm text-ink-soft">{print.meta}</p>
      {print.href && (
        <Link
          to={print.href}
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold underline underline-offset-4"
        >
          {print.href.startsWith('/eventos/') ? 'Entrar al evento' : 'Ver la cobertura'}
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      )}
    </m.div>
  );
}

/** Indicación de recorrido: una línea que se llena a medida que caminás la sala. */
function WalkHint({ progress, total }: { progress: MotionValue<number>; total: number }) {
  const scaleX = useSpring(progress, { stiffness: 140, damping: 30 });
  return (
    <div className="hidden w-56 sm:block">
      <p className="flex items-center gap-2 text-sm font-semibold text-ink-soft">
        <ArrowDown aria-hidden className="size-4" />
        Bajá para recorrer la muestra
      </p>
      <div className="mt-3 h-px bg-line">
        <m.div style={{ scaleX }} className="h-px origin-left bg-ink" />
      </div>
      <p className="mt-2 text-xs text-ink-muted tabular-nums">{total} copias en la pared</p>
    </div>
  );
}

/** Mientras baja three.js: la pared vacía, sin saltos de layout. */
function WallFallback() {
  return (
    <div className="size-full bg-[linear-gradient(90deg,var(--color-paper),var(--color-paper-sunken))]" />
  );
}

/** Sin WebGL (o si falla), la sala queda como pared lisa: el texto y la cartela siguen. */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? <WallFallback /> : this.props.children;
  }
}

/* ───────────────────────── Eventos ───────────────────────── */

function Events() {
  const albums = useAlbums();
  const items = albums.data?.items ?? [];
  // Cuelga grande el evento más nuevo que ya tiene portada; uno sin fotos no puede ser la obra principal.
  const first = items.find((album) => album.coverUrl) ?? items[0];
  const others = items.filter((album) => album !== first);
  // El segundo cuelga al lado del principal, debajo del texto de sala; el resto, en la pared.
  const [second, ...rest] = others;

  return (
    <section id="eventos" aria-labelledby="eventos-titulo" className="mt-24 scroll-mt-20 sm:mt-32">
      <Container className="space-y-12">
        <ScrollBlur blur={6}>
          <SectionHeading
            id="eventos-titulo"
            aside={
              albums.isSuccess && items.length > 0
                ? `${String(items.length)} ${items.length === 1 ? 'evento' : 'eventos'}`
                : undefined
            }
          >
            Eventos
          </SectionHeading>
        </ScrollBlur>
        {albums.isPending ? (
          <div aria-label="Cargando eventos" className="grid gap-x-10 gap-y-14 md:grid-cols-2">
            {Array.from({ length: 2 }, (_, i) => (
              <div key={i} className="bg-paper-raised p-4 ring-1 ring-line">
                <div className="aspect-[4/3] animate-pulse bg-paper-sunken" />
              </div>
            ))}
          </div>
        ) : albums.isError ? (
          <ErrorState message={errorMessage(albums.error)} onRetry={() => void albums.refetch()} />
        ) : !first ? (
          <EmptyState title="Todavía no hay eventos">
            Cuando se publiquen las fotos de un evento, van a aparecer acá.
          </EmptyState>
        ) : (
          <>
            {/* El más nuevo cuelga solo y más grande: el calendario es la profundidad. */}
            <div className="grid items-start gap-x-12 gap-y-14 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
              {/* Cada pieza se enfoca con el scroll, escalonada: la obra principal primero. */}
              <ScrollBlur>
                <AlbumCard album={first} feature priority uncover={false} />
              </ScrollBlur>
              <div className="flex flex-col gap-12">
                <ScrollBlur index={1} blur={6} className="max-w-sm space-y-4">
                  <p className="text-lg leading-relaxed text-ink-soft">
                    El último evento con fotos. Entrá, buscá tus fotos, sumalas al carrito y
                    llevátelas en calidad original.
                  </p>
                  <DiscountNote />
                </ScrollBlur>
                {second && (
                  <ScrollBlur index={2}>
                    <AlbumCard album={second} uncover={false} />
                  </ScrollBlur>
                )}
              </div>
            </div>
            {rest.length > 0 && (
              <ul className="grid gap-x-10 gap-y-16 sm:grid-cols-2 xl:grid-cols-3">
                {rest.map((album, i) => (
                  <li key={album.id} className="min-w-0">
                    <ScrollBlur index={i % 3}>
                      <AlbumCard album={album} uncover={false} />
                    </ScrollBlur>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Container>
    </section>
  );
}

/* ───────────────────────── Cobertura (servicios) ───────────────────────── */

function Coverage() {
  const site = useSite();
  const images = site.isError ? [] : site.data?.images;
  const [photo] = photosForSlot(images, 'coverage', COVERAGE_FILL);
  return (
    <section
      id="servicios"
      aria-labelledby="servicios-titulo"
      className="mt-32 scroll-mt-20 sm:mt-40"
    >
      <Container className="grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-20">
        <FramedPhoto photo={photo} className="aspect-[4/5]" />
        <Reveal>
          <h2 id="servicios-titulo" className="text-[clamp(2rem,4.2vw,3.5rem)] display">
            Cobertura de partidos, torneos y eventos.
          </h2>
          <p className="mt-6 max-w-[36rem] text-lg leading-relaxed text-ink-soft">
            Voy a la cancha, cubro el evento completo y publico todas las fotos en su propia sala de
            esta web. Cada jugador y cada familia busca las suyas y se las lleva en calidad
            original, sin que el club tenga que organizar nada.
          </p>
          <dl className="mt-10 grid gap-x-10 gap-y-6 border-t border-line pt-8 sm:grid-cols-2">
            <div>
              <dt className="font-semibold">Para clubes y organizadores</dt>
              <dd className="mt-1 text-ink-soft">
                Partidos de liga, finales, torneos, encuentros y carreras.
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Para jugadores y familias</dt>
              <dd className="mt-1 text-ink-soft">
                Todas las fotos se ven gratis con marca de agua; pagás con Mercado Pago solo las que
                te llevás.
              </dd>
            </div>
          </dl>
          <div className="mt-10 flex flex-wrap gap-3">
            {site.data?.whatsappNumber && (
              <a
                href={whatsappLink(
                  site.data.whatsappNumber,
                  'Hola! Quiero consultar por la cobertura de un evento.',
                )}
                target="_blank"
                rel="noreferrer"
                className={buttonClasses('primary', 'lg')}
              >
                <MessageCircle aria-hidden className="size-5" />
                Pedir una cobertura
              </a>
            )}
            <ButtonLink to="/#eventos" variant="outline" size="lg">
              Ver eventos publicados
            </ButtonLink>
          </div>
        </Reveal>
      </Container>
      <SportsCorridor />
    </section>
  );
}

/**
 * El pasillo de deportes: una fila de copias que se desliza en horizontal mientras bajás
 * (el mismo gesto de caminar la sala, ahora de costado). Las fotos las elige el dueño; si todavía
 * no eligió, son ilustrativas.
 */
function SportsCorridor() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const site = useSite();
  const photos = photosForSlot(site.isError ? [] : site.data?.images, 'sport', SPORTS);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const x = useTransform(scrollYProgress, [0, 1], ['4%', '-30%']);
  return (
    <div ref={ref} className="mt-24 overflow-hidden py-4 sm:mt-32">
      <Container>
        <h3 className="text-2xl display">Deportes que cubro</h3>
      </Container>
      <m.ul
        style={reduced ? {} : { x }}
        className="mt-8 flex min-h-64 w-max gap-8 px-4 sm:px-6 lg:px-10"
      >
        {photos.map((photo) => (
          <li key={photo.key} className="w-[min(72vw,24rem)] shrink-0">
            <FramedPhoto photo={photo} className="aspect-[4/3]" />
            <p className="mt-3 flex items-baseline justify-between gap-3">
              <span className="font-semibold">{photo.label}</span>
              {photo.illustrative && (
                <span className="text-xs text-ink-muted">Foto ilustrativa</span>
              )}
            </p>
          </li>
        ))}
      </m.ul>
    </div>
  );
}

/**
 * Copia enmarcada (del dueño o de muestra) que se descubre al entrar en pantalla. Sin foto
 * (mientras carga /api/site) queda el marco vacío, con la misma medida.
 */
function FramedPhoto({
  photo,
  className = '',
}: {
  photo: ShownPhoto | undefined;
  className?: string;
}) {
  return (
    <Uncover innerClassName="bg-paper-raised p-3 shadow-[0_14px_30px_-22px_oklch(0_0_0/0.55)] ring-1 ring-line sm:p-4">
      {photo ? (
        <img
          src={photo.src}
          alt={photo.alt}
          title={photo.author ? `Foto ilustrativa: ${photo.author}` : undefined}
          loading="lazy"
          decoding="async"
          className={`w-full bg-paper-sunken object-cover ${className}`}
        />
      ) : (
        <span className={`block w-full bg-paper-sunken ${className}`} />
      )}
    </Uncover>
  );
}

/** "Llevando varias, pagás menos": los descuentos por cantidad vigentes, si hay. */
function DiscountNote() {
  const tiers = useSite().data?.discountTiers ?? [];
  if (tiers.length === 0) return null;
  return (
    <p className="border-l-2 border-ink pl-3 text-ink">
      <span className="font-semibold">Llevando varias, pagás menos.</span>{' '}
      <span className="text-ink-soft">
        {sortedTiers(tiers)
          .map((tier) => tierLabel(tier))
          .join(' · ')}
        .
      </span>
    </p>
  );
}

/* ───────────────────────── Cómo comprar ───────────────────────── */

function useSteps() {
  const discounts = tiersSentence(useSite().data?.discountTiers ?? []);
  return [
    {
      title: 'Elegí tus fotos',
      text: 'Entrá a la sala de tu partido, mirá todas las fotos gratis con marca de agua y sumá al carrito las que quieras.',
    },
    {
      title: 'Pagá con Mercado Pago',
      text: discounts
        ? `Pagás todo el carrito junto, con tarjeta o con dinero en tu cuenta de Mercado Pago. Llevando varias pagás menos: ${discounts}.`
        : 'Pagás todo el carrito junto, con tarjeta o con dinero en tu cuenta de Mercado Pago.',
    },
    {
      title: 'Descargá los originales',
      text: 'Apenas se aprueba el pago, tus fotos quedan en Mi cuenta, en calidad original y sin marca de agua, para descargar cuando quieras.',
    },
  ];
}

/** Texto de sala: los tres pasos en orden (el número importa), unidos por la línea del recorrido. */
function HowToBuy() {
  const steps = useSteps();
  return (
    <section
      id="como-comprar"
      aria-labelledby="como-comprar-titulo"
      className="mt-32 scroll-mt-20 sm:mt-40"
    >
      <Container>
        <Reveal>
          <SectionHeading id="como-comprar-titulo">Cómo comprar</SectionHeading>
        </Reveal>
        <HowToBuySteps steps={steps} />
      </Container>
    </section>
  );
}
