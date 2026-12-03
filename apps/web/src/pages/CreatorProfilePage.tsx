import type { PublicCreator } from '@app/shared';
import { useCallback, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { Button } from '../components/ui/Button';
import { Container, SectionHeading } from '../components/ui/Layout';
import { Notice } from '../components/ui/Notice';
import { EmptyState, ErrorState, Loading } from '../components/ui/States';
import { AccessMark } from '../components/ui/Ticket';
import { useToast } from '../components/ui/toast-context';
import { photoNumber } from '../features/images/numbering';
import { type GridItem, PhotoGrid, PhotoGridSkeleton } from '../features/images/PhotoGrid';
import { PhotoViewer, type ViewerItem } from '../features/images/PhotoViewer';
import { useCreator, useGallery, useImage } from '../features/images/use-images';
import { type UnlockTarget, UnlockDialog } from '../features/unlock/UnlockDialog';
import { formatCoins } from '../features/wallet/format';
import { ApiError, errorMessage } from '../lib/api-client';
import { NotFoundPage } from './NotFoundPage';

/** Perfil público: la "tapa del programa" y la formación de fotos. */
export function CreatorProfilePage() {
  const { handle = '' } = useParams();
  const creator = useCreator(handle);

  if (creator.isPending) return <Loading />;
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
        <SectionHeading aside={<Legend />}>Fotos</SectionHeading>
        <Gallery handle={handle} total={profile.imageCount} />
      </Container>
    </>
  );
}

function Cover({ profile }: { profile: PublicCreator }) {
  return (
    <header>
      {profile.coverUrl && (
        <img
          src={profile.coverUrl}
          alt=""
          className="aspect-[2/1] max-h-[46vh] w-full object-cover sm:aspect-[3/1]"
        />
      )}
      <div className="bg-club text-white">
        <Container className="flex flex-col gap-6 pt-8 pb-8 sm:flex-row sm:items-end sm:gap-8 sm:pt-10">
          {profile.avatarUrl && (
            <img
              src={profile.avatarUrl}
              alt=""
              className={`size-24 shrink-0 border-[3px] border-white object-cover sm:size-32 ${profile.coverUrl ? '-mt-20 sm:-mt-24' : ''}`}
            />
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-[clamp(3.25rem,10vw,6rem)] display break-words">
              {profile.displayName}
            </h1>
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-semibold text-club-ink">
              <span>@{profile.handle}</span>
              <span>
                <span className="text-xl numeral text-white">{profile.imageCount}</span>{' '}
                {profile.imageCount === 1 ? 'foto' : 'fotos'}
              </span>
            </p>
          </div>
          {profile.bio && (
            <p className="max-w-prose whitespace-pre-line text-club-ink sm:max-w-sm sm:text-right">
              {profile.bio}
            </p>
          )}
        </Container>
      </div>
    </header>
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
            No encontramos esa foto. Puede que el fotógrafo la haya quitado.{' '}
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
