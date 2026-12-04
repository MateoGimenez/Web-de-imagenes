import type { ImagePage } from '@app/shared';
import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { Notice } from '../../components/ui/Notice';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { ApiError, errorMessage } from '../../lib/api-client';
import { type UnlockTarget, UnlockDialog } from '../unlock/UnlockDialog';
import { formatCoins } from '../wallet/format';
import { photoNumber } from './numbering';
import { cart } from '../cart/cart-store';
import { type GridItem, PhotoGrid, PhotoGridSkeleton } from './PhotoGrid';
import { PhotoViewer, type ViewerItem } from './PhotoViewer';
import { useImage } from './use-images';

/**
 * Galería pública con visor y desbloqueo: la usan el perfil del fotógrafo y cada evento.
 * `gallery` es la consulta paginada de fotos; `total`, cuántas hay en total (para la numeración).
 * El visor se abre con ?foto=<id> en la URL (se puede compartir el enlace).
 */
export function GallerySection({
  gallery,
  total,
  label,
  emptyText,
}: {
  gallery: UseInfiniteQueryResult<InfiniteData<ImagePage>>;
  total: number;
  label: string;
  emptyText: string;
}) {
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
    return <EmptyState title="Todavía no hay fotos">{emptyText}</EmptyState>;
  }

  return (
    <>
      <PhotoGrid
        label={label}
        items={items}
        selectable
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
          cart.remove(imageId);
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
