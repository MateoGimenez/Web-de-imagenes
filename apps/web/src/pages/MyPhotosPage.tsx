import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Button, ButtonLink } from '../components/ui/Button';
import { Container, PageBand } from '../components/ui/Layout';
import { EmptyState, ErrorState } from '../components/ui/States';
import { type GridItem, PhotoGrid, PhotoGridSkeleton } from '../features/images/PhotoGrid';
import { PhotoViewer } from '../features/images/PhotoViewer';
import { useMyUnlocks } from '../features/images/use-images';
import { formatCoins } from '../features/wallet/format';
import { errorMessage } from '../lib/api-client';

const dateFormat = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium' });

/** "Mis fotos": todo lo que el usuario desbloqueó, para volver a verlo en original. */
export function MyPhotosPage() {
  const unlocks = useMyUnlocks();
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const items: GridItem[] = useMemo(
    () =>
      (unlocks.data?.pages.flatMap((page) => page.items) ?? []).map((unlock) => ({
        image: unlock.image,
        number: null,
        caption: (
          <>
            <Link to={`/c/${unlock.image.creatorHandle}`} className="font-semibold hover:underline">
              @{unlock.image.creatorHandle}
            </Link>{' '}
            · pagaste {formatCoins(unlock.paidCoins)} el{' '}
            {dateFormat.format(new Date(unlock.unlockedAt))}
          </>
        ),
      })),
    [unlocks.data],
  );

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = unlocks;
  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  return (
    <>
      <title>Mis fotos</title>
      <PageBand
        title="Mis fotos"
        meta="Las fotos que desbloqueaste, en calidad original. Siempre podés volver a verlas acá."
      />
      <Container className="mt-10">
        {unlocks.isPending ? (
          <PhotoGridSkeleton count={4} />
        ) : unlocks.isError ? (
          <ErrorState
            message={errorMessage(unlocks.error)}
            onRetry={() => void unlocks.refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            title="Todavía no desbloqueaste fotos"
            action={<ButtonLink to="/#fotografos">Buscar fotógrafos</ButtonLink>}
          >
            Cuando desbloquees una foto, va a quedar guardada acá.
          </EmptyState>
        ) : (
          <>
            <PhotoGrid label="Fotos desbloqueadas" items={items} onOpen={setOpenIndex} />
            {hasNextPage && (
              <div className="flex justify-center pt-8">
                <Button variant="outline" pending={isFetchingNextPage} onClick={loadMore}>
                  Ver más
                </Button>
              </div>
            )}
            <PhotoViewer
              items={items}
              index={openIndex}
              onIndexChange={setOpenIndex}
              onClose={() => {
                setOpenIndex(null);
              }}
              hasMore={hasNextPage}
              onLoadMore={loadMore}
              showCreator
            />
          </>
        )}
      </Container>
    </>
  );
}
