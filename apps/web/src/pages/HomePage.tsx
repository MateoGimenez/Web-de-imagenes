import { ArrowRight, MessageCircle } from 'lucide-react';
import { m, useReducedMotion } from 'motion/react';
import { Component, lazy, type ReactNode, Suspense, useEffect } from 'react';
import { useLocation } from 'react-router';
import { Reveal, StaggerItem } from '../components/motion/Reveal';
import { ButtonLink } from '../components/ui/Button';
import { buttonClasses } from '../components/ui/button-styles';
import { Container, SectionHeading } from '../components/ui/Layout';
import { EmptyState, ErrorState } from '../components/ui/States';
import { BRAND_NAME } from '../config/brand';
import { AlbumCard } from '../features/albums/AlbumCard';
import { useAlbums } from '../features/albums/use-albums';
import { useSite, whatsappLink } from '../features/site/use-site';
import { errorMessage } from '../lib/api-client';
import { revealItem, stagger, useEntrance } from '../lib/motion';
import { useGridColumns } from '../lib/use-grid-columns';

// La escena 3D (three.js) se baja aparte y después del texto: no frena la primera pintura.
const PhotoRing = lazy(() => import('../features/home/PhotoRing'));

export function HomePage() {
  const location = useLocation();
  const albumsLoaded = useAlbums().isSuccess;

  // Los enlaces "/#eventos" llevan a la lista cuando ya cargó (si no, el scroll queda corto).
  useEffect(() => {
    if (location.hash === '#eventos' && albumsLoaded) {
      document.getElementById('eventos')?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [location.hash, albumsLoaded]);

  return (
    <>
      <title>{`${BRAND_NAME}: fotos de tus eventos`}</title>
      <Hero />
      <Container className="mt-20 space-y-10">
        <Reveal>
          <SectionHeading id="eventos">Eventos</SectionHeading>
        </Reveal>
        <AlbumList />
      </Container>
      <HowToBuy />
      <WhatsAppBand />
    </>
  );
}

function Hero() {
  const site = useSite().data;
  const albums = useAlbums().data?.items ?? [];
  const reduced = useReducedMotion() ?? false;
  const initial = useEntrance();
  const covers = albums.flatMap((album) => (album.coverUrl ? [album.coverUrl] : [])).slice(0, 8);

  return (
    <section className="relative isolate overflow-hidden bg-aurora">
      {/* La escena va detrás; un velo del color del fondo mantiene legible el texto. */}
      <div className="absolute inset-0 -z-10 lg:left-[30%]">
        <Scene3DBoundary>
          <Suspense fallback={null}>
            <PhotoRing urls={covers} reduced={reduced} />
          </Suspense>
        </Scene3DBoundary>
      </div>
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-paper/70 lg:bg-transparent lg:bg-[linear-gradient(90deg,var(--color-paper)_28%,transparent_62%)]"
      />
      <Container className="grid min-h-[min(86svh,50rem)] content-center py-20">
        {/* El titular se pinta de entrada (LCP); entran después el texto y los botones. */}
        <m.div
          variants={stagger(0.08, 0.05)}
          initial={initial}
          animate="visible"
          className="max-w-2xl"
        >
          <h1 className="text-[clamp(2.75rem,7.4vw,5.75rem)] display">
            Tus fotos del evento, en <span className="text-neon">alta</span>.
          </h1>
          <m.p variants={revealItem} className="mt-6 max-w-xl text-lg text-ink-soft">
            Buscá tu partido, mirá todas las fotos gratis con marca de agua y llevate las tuyas en
            calidad original.
          </m.p>
          <m.div variants={revealItem} className="mt-9 flex flex-wrap gap-3">
            <ButtonLink
              to="/#eventos"
              size="lg"
              icon={<ArrowRight aria-hidden className="size-5" />}
            >
              Ver eventos
            </ButtonLink>
            {site?.whatsappNumber && (
              <a
                href={whatsappLink(
                  site.whatsappNumber,
                  'Hola! Tengo una consulta sobre las fotos.',
                )}
                target="_blank"
                rel="noreferrer"
                className={buttonClasses('outline', 'lg')}
              >
                <MessageCircle aria-hidden className="size-5" />
                Consultar por WhatsApp
              </a>
            )}
          </m.div>
        </m.div>
      </Container>
    </section>
  );
}

/** Si el navegador no tiene WebGL (o una foto no carga), el hero queda sin escena, sin error. */
class Scene3DBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

function AlbumList() {
  const albums = useAlbums();
  const columns = useGridColumns(
    [
      [1280, 3],
      [640, 2],
    ],
    1,
  );

  if (albums.isPending) {
    return (
      <ul
        aria-label="Cargando eventos"
        className="grid gap-x-6 gap-y-12 sm:grid-cols-2 xl:grid-cols-3"
      >
        {Array.from({ length: 3 }, (_, i) => (
          <li key={i}>
            <div className="aspect-[4/3] animate-pulse rounded-card bg-paper-sunken" />
            <div className="mt-4 h-7 w-2/3 rounded bg-paper-sunken" />
          </li>
        ))}
      </ul>
    );
  }
  if (albums.isError) {
    return (
      <ErrorState message={errorMessage(albums.error)} onRetry={() => void albums.refetch()} />
    );
  }
  if (albums.data.items.length === 0) {
    return (
      <EmptyState title="Todavía no hay eventos">
        Cuando se publiquen las fotos de un evento, van a aparecer acá.
      </EmptyState>
    );
  }
  return (
    <ul className="grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 xl:grid-cols-3">
      {albums.data.items.map((album, index) => (
        <StaggerItem key={album.id} index={index} columns={columns} className="min-w-0">
          <AlbumCard album={album} priority={index < columns} />
        </StaggerItem>
      ))}
    </ul>
  );
}

const STEPS = [
  {
    title: 'Buscá tu evento',
    text: 'Entrá al evento y mirá todas las fotos gratis, con marca de agua.',
  },
  {
    title: 'Cargá coins por transferencia',
    text: 'Elegís un paquete, transferís al alias y apenas el fotógrafo ve la transferencia, las coins aparecen en tu billetera.',
  },
  {
    title: 'Desbloqueá tus fotos',
    text: 'Cada foto se desbloquea una sola vez y queda en "Mis fotos", en calidad original, para descargar cuando quieras.',
  },
] as const;

function HowToBuy() {
  const columns = useGridColumns([[768, 3]], 1);
  return (
    <Container className="mt-28 space-y-10">
      <Reveal>
        <SectionHeading>Cómo comprar</SectionHeading>
      </Reveal>
      {/* Los pasos van en orden (el número importa): una línea de neón los une en pantallas
          anchas, como una pista. */}
      <ol className="relative grid gap-10 md:grid-cols-3 md:gap-8">
        <span
          aria-hidden
          className="absolute top-6 right-[16%] left-[16%] hidden h-px bg-[linear-gradient(90deg,var(--color-club),var(--color-neon))] md:block"
        />
        {STEPS.map((step, i) => (
          <StaggerItem key={step.title} index={i} columns={columns} step={0.1} className="relative">
            <span className="relative grid size-12 place-items-center rounded-full border border-neon bg-paper text-xl numeral text-neon">
              {i + 1}
            </span>
            <h3 className="mt-5 text-xl font-bold">{step.title}</h3>
            <p className="mt-2 max-w-sm text-ink-soft">{step.text}</p>
          </StaggerItem>
        ))}
      </ol>
    </Container>
  );
}

function WhatsAppBand() {
  const site = useSite().data;
  if (!site?.whatsappNumber) return null;
  return (
    <Container className="mt-28">
      <Reveal className="relative isolate overflow-hidden rounded-card border border-line px-6 py-12 bg-aurora sm:px-12">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-xl">
            <h2 className="text-3xl display sm:text-4xl">¿Dudas con una foto o con tu pago?</h2>
            <p className="mt-3 text-ink-soft">
              Escribinos por WhatsApp y te respondemos personalmente.
            </p>
          </div>
          <a
            href={whatsappLink(site.whatsappNumber, 'Hola! Tengo una consulta sobre las fotos.')}
            target="_blank"
            rel="noreferrer"
            className={buttonClasses('primary', 'lg')}
          >
            <MessageCircle aria-hidden className="size-5" />
            Escribir por WhatsApp
          </a>
        </div>
      </Reveal>
    </Container>
  );
}
