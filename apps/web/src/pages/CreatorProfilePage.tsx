import type { PublicCreator } from '@app/shared';
import { m, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { CountUp } from '../components/motion/CountUp';
import { Reveal } from '../components/motion/Reveal';
import { Button } from '../components/ui/Button';
import { Container, SectionHeading } from '../components/ui/Layout';
import { Notice } from '../components/ui/Notice';
import { EmptyState, ErrorState } from '../components/ui/States';
import { AccessMark } from '../components/ui/Ticket';
import { useToast } from '../components/ui/toast-context';
import { photoNumber } from '../features/images/numbering';
import { type GridItem, PhotoGrid, PhotoGridSkeleton } from '../features/images/PhotoGrid';
import { PhotoViewer, type ViewerItem } from '../features/images/PhotoViewer';
import { useCreator, useGallery, useImage } from '../features/images/use-images';
import { type UnlockTarget, UnlockDialog } from '../features/unlock/UnlockDialog';
import { formatCoins } from '../features/wallet/format';
import { ApiError, errorMessage } from '../lib/api-client';
import { headlineLine, revealItem, stagger } from '../lib/motion';
import { NotFoundPage } from './NotFoundPage';

/** Perfil público: la "tapa del programa" y la formación de fotos. */
export function CreatorProfilePage() {
  const { handle = '' } = useParams();
  const creator = useCreator(handle);
  // La galería se pide en paralelo con el perfil (no recién cuando el perfil llega).
  useGallery(handle);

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
      <Container className="mt-10 space-y-6">
        <Reveal>
          <SectionHeading aside={<Legend />}>Fotos</SectionHeading>
        </Reveal>
        <Gallery handle={handle} total={profile.imageCount} />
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
      <div className="aspect-[2/1] max-h-[46vh] w-full animate-pulse bg-club-deep sm:aspect-[3/1]" />
      <div className="bg-club">
        <Container className="pt-8 pb-8 sm:pt-10">
          <div className="h-[clamp(3.25rem,10vw,6rem)] w-2/3 max-w-xl bg-club-deep" />
          <div className="mt-3 h-6 w-48 bg-club-deep" />
        </Container>
      </div>
      <Container className="mt-10 space-y-6">
        <div className="h-14 border-b-[3px] border-ink" />
        <PhotoGridSkeleton />
      </Container>
    </div>
  );
}

function Cover({ profile }: { profile: PublicCreator }) {
  return (
    <header>
      {profile.coverUrl && <ParallaxCover src={profile.coverUrl} />}
      <div className="bg-club text-white">
        {/* La tapa del programa se arma en orden: avatar, nombre, datos y bio. */}
        <m.div variants={stagger(0.08)} initial="hidden" animate="visible">
          <Container className="flex flex-col gap-6 pt-8 pb-8 sm:flex-row sm:items-end sm:gap-8 sm:pt-10">
            {profile.avatarUrl && (
              <m.img
                variants={revealItem}
                src={profile.avatarUrl}
                alt=""
                className={`relative size-24 shrink-0 border-[3px] border-white object-cover sm:size-32 ${profile.coverUrl ? '-mt-20 sm:-mt-24' : ''}`}
              />
            )}
            <div className="min-w-0 flex-1">
              <h1 className="text-[clamp(3.25rem,10vw,6rem)] display break-words">
                {/* El renglón recorta el nombre mientras sube: el relleno arriba y abajo (compensado
                    con márgenes negativos) deja lugar a tildes y descendentes, que la interlínea
                    0.88 del display deja afuera. */}
                <span className="-my-[0.14em] block overflow-hidden py-[0.14em]">
                  <m.span className="block" variants={headlineLine}>
                    {profile.displayName}
                  </m.span>
                </span>
              </h1>
              <m.p
                variants={revealItem}
                className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-semibold text-club-ink"
              >
                <span className="min-w-0 break-all">@{profile.handle}</span>
                <span>
                  <CountUp
                    value={profile.imageCount}
                    format={(n) => count.format(n)}
                    className="text-xl numeral text-white"
                  />{' '}
                  {profile.imageCount === 1 ? 'foto' : 'fotos'}
                </span>
              </m.p>
            </div>
            {profile.bio && (
              <m.p
                variants={revealItem}
                className="max-w-prose min-w-0 [overflow-wrap:anywhere] whitespace-pre-line text-club-ink sm:max-w-sm sm:shrink sm:text-right"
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
 * Portada con parallax sutil: la foto baja más lento que la página al scrollear.
 * Está agrandada un poco para que el desplazamiento nunca deje ver el borde.
 */
function ParallaxCover({ src }: { src: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], ['0%', '18%']);
  return (
    <div
      ref={ref}
      className="aspect-[2/1] max-h-[46vh] w-full overflow-hidden bg-club sm:aspect-[3/1]"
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
  );
}

/** Referencias del programa: qué significa cada marca. */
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

function Gallery({ handle, total }: { handle: string; total: number }) {
  const gallery = useGallery(handle);
  const [searchParams, setSearchParams] = useSearchParams();
  const fotoId = searchParams.get('foto');
  const [unlockTarget, setUnlockTarget] = useState<UnlockTarget | null>(null);
  const [celebrateId, setCelebrateId] = useState<string | null>(null);
  const toast = useToast();

  const items: GridItem[] = useMemo(
    () =>
      (gallery.data?.pages.flatMap((page) => page.items) ?? []).map((image, index) => ({
        image,
        number: photoNumber(total, index),
      })),
    [gallery.data, total],
  );

  const indexInGallery = fotoId ? items.findIndex((item) => item.image.id === fotoId) : -1;
  // Enlace directo a una foto que no está entre las cargadas (o que está oculta): se pide sola.
  const needsStandalone = fotoId !== null && !gallery.isPending && indexInGallery === -1;
  const standalone = useImage(needsStandalone ? fotoId : null);

  const viewerItems: ViewerItem[] =
    needsStandalone && standalone.data ? [{ image: standalone.data.image, number: null }] : items;
  const viewerIndex = needsStandalone
    ? standalone.data
      ? 0
      : null
    : indexInGallery === -1
      ? null
      : indexInGallery;

  const openPhoto = useCallback(
    (id: string, replace = false) => {
      setSearchParams({ foto: id }, { replace, preventScrollReset: true });
    },
    [setSearchParams],
  );
  const closeViewer = useCallback(() => {
    setSearchParams({}, { replace: true, preventScrollReset: true });
  }, [setSearchParams]);

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = gallery;
  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (gallery.isPending) return <PhotoGridSkeleton />;
  if (gallery.isError) {
    return (
      <ErrorState message={errorMessage(gallery.error)} onRetry={() => void gallery.refetch()} />
    );
  }
  if (items.length === 0) {
    return (
      <EmptyState title="Todavía no hay fotos">
        Cuando el fotógrafo publique fotos, van a aparecer acá.
      </EmptyState>
    );
  }

  return (
    <>
      <PhotoGrid
        label="Fotos del fotógrafo"
        items={items}
        onOpen={(index) => {
          const item = items[index];
          if (item) openPhoto(item.image.id);
        }}
      />

      <div className="flex flex-col items-center gap-3 pt-6">
        <p className="text-sm text-ink-soft">
          Mostrando <span className="font-semibold text-ink tabular-nums">{items.length}</span> de{' '}
          <span className="tabular-nums">{Math.max(total, items.length)}</span>
        </p>
        {hasNextPage && (
          <Button variant="outline" pending={isFetchingNextPage} onClick={loadMore}>
            Ver más fotos
          </Button>
        )}
      </div>

      {needsStandalone && standalone.isError && (
        <div className="fixed inset-x-4 bottom-4 z-40 mx-auto max-w-md">
          <Notice tone="error">
            {standalone.error instanceof ApiError && standalone.error.status === 404 ? (
              'No encontramos esa foto. Puede que el fotógrafo la haya quitado.'
            ) : (
              <>
                {errorMessage(standalone.error)}{' '}
                <button
                  type="button"
                  onClick={() => void standalone.refetch()}
                  className="font-semibold underline"
                >
                  Reintentar
                </button>
              </>
            )}{' '}
            <button type="button" onClick={closeViewer} className="font-semibold underline">
              Cerrar aviso
            </button>
          </Notice>
        </div>
      )}

      <PhotoViewer
        items={viewerItems}
        index={viewerIndex}
        total={needsStandalone ? undefined : Math.max(total, items.length)}
        onIndexChange={(index) => {
          const item = viewerItems[index];
          if (item) openPhoto(item.image.id, true);
        }}
        onClose={closeViewer}
        onUnlock={setUnlockTarget}
        hasMore={!needsStandalone && hasNextPage}
        onLoadMore={loadMore}
        celebrateId={celebrateId}
      />

      <UnlockDialog
        target={unlockTarget}
        onClose={() => {
          setUnlockTarget(null);
        }}
        onUnlocked={(imageId, balance, alreadyUnlocked) => {
          setUnlockTarget(null);
          setCelebrateId(imageId);
          toast({
            message: alreadyUnlocked
              ? 'Ya tenías esta foto. No se te cobró de nuevo.'
              : `¡Es tuya! Te quedan ${formatCoins(balance)}.`,
          });
        }}
      />
    </>
  );
}
