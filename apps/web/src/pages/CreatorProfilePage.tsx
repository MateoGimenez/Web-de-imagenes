import type { PublicCreator } from '@app/shared';
import { m, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { useRef } from 'react';
import { useParams } from 'react-router';
import { CountUp } from '../components/motion/CountUp';
import { Reveal } from '../components/motion/Reveal';
import { Container, SectionHeading } from '../components/ui/Layout';
import { ErrorState } from '../components/ui/States';
import { AccessMark } from '../components/ui/Ticket';
import { GallerySection } from '../features/images/GallerySection';
import { PhotoGridSkeleton } from '../features/images/PhotoGrid';
import { useCreator, useGallery } from '../features/images/use-images';
import { ApiError, errorMessage } from '../lib/api-client';
import { revealItem, stagger, useEntrance } from '../lib/motion';
import { NotFoundPage } from './NotFoundPage';

/** Perfil público: la sala del fotógrafo, con su portada colgada y todas sus copias. */
export function CreatorProfilePage() {
  const { handle = '' } = useParams();
  const creator = useCreator(handle);
  // La galería se pide en paralelo con el perfil (no recién cuando el perfil llega).
  const gallery = useGallery(handle);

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
  return (
    <>
      <title>{`${profile.displayName} (@${profile.handle})`}</title>
      <Cover profile={profile} />
      <Container className="mt-14 space-y-10">
        <Reveal>
          <SectionHeading aside={<Legend />}>Fotos</SectionHeading>
        </Reveal>
        <GallerySection
          gallery={gallery}
          total={profile.imageCount}
          label="Fotos del fotógrafo"
          emptyText="Cuando el fotógrafo publique fotos, van a aparecer acá."
        />
      </Container>
    </>
  );
}

const count = new Intl.NumberFormat('es-AR');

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
        <Container className="pt-8 pb-8 sm:pt-10">
          <div className="h-[clamp(2.25rem,5.5vw,4rem)] w-2/3 max-w-xl bg-paper-sunken" />
          <div className="mt-3 h-6 w-48 bg-paper-sunken" />
        </Container>
      </div>
      <Container className="mt-10 space-y-6">
        <div className="h-14 border-b border-line" />
        <PhotoGridSkeleton />
      </Container>
    </div>
  );
}

function Cover({ profile }: { profile: PublicCreator }) {
  const initial = useEntrance();
  return (
    <header className="border-b border-rule bg-wall">
      {profile.coverUrl && <ParallaxCover src={profile.coverUrl} />}
      <div>
        {/* La tapa se arma en orden: avatar, nombre, datos y bio. */}
        <m.div variants={stagger(0.08)} initial={initial} animate="visible">
          <Container className="flex flex-col gap-6 pt-8 pb-8 sm:flex-row sm:items-end sm:gap-8 sm:pt-10">
            {profile.avatarUrl && (
              <m.img
                variants={revealItem}
                src={profile.avatarUrl}
                alt=""
                className="size-24 shrink-0 border border-line bg-paper-raised object-cover p-1 shadow-[0_12px_24px_-16px_oklch(0_0_0/0.5)] sm:size-32 sm:p-1.5"
              />
            )}
            <div className="min-w-0 flex-1">
              {/* El nombre se pinta de entrada, sin animar: suele ser el elemento más grande de
                  la carga (LCP). Después entran los datos y la bio. */}
              <h1 className="text-[clamp(2.25rem,5.5vw,4rem)] display break-words">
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
              </m.p>
            </div>
            {profile.bio && (
              <m.p
                variants={revealItem}
                className="max-w-prose min-w-0 [overflow-wrap:anywhere] whitespace-pre-line text-ink-soft sm:max-w-sm sm:shrink sm:text-right"
              >
                {profile.bio}
              </m.p>
            )}
          </Container>
        </m.div>
      </div>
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

/** Referencias de las cartelas: qué significa cada marca. */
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
