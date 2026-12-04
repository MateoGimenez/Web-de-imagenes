import type { UnlockedImage } from '@app/shared';
import { ArrowRight, Check, Download, ExternalLink } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Button, ButtonLink } from '../../components/ui/Button';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { errorMessage } from '../../lib/api-client';
import { formatPrice } from '../../lib/money';
import { formatEventDate } from '../albums/format';
import { type GridItem, PhotoGrid, PhotoGridSkeleton } from '../images/PhotoGrid';
import { PhotoViewer } from '../images/PhotoViewer';
import { useMyUnlocks, useOpenOriginal } from '../images/use-images';
import { groupByEvent, type PhotoGroup } from './group-photos';
import { useBatchDownload, useSingleDownload } from './use-downloads';

const count = new Intl.NumberFormat('es-AR');
const fotos = (n: number) => `${count.format(n)} ${n === 1 ? 'foto' : 'fotos'}`;

/**
 * "Mis fotos": lo comprado, agrupado por evento, con la descarga del original de cada foto y la
 * de todo el evento de una vez. Se carga todo (son pocas por persona) para poder agrupar bien.
 */
export function PurchasedPhotos() {
  const unlocks = useMyUnlocks();
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const { hasNextPage, isFetchingNextPage, fetchNextPage, isError } = unlocks;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && !isError) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, isError, fetchNextPage]);

  const groups = useMemo(
    () => groupByEvent(unlocks.data?.pages.flatMap((page) => page.items) ?? []),
    [unlocks.data],
  );

  // El visor recorre todas las fotos, evento tras evento, en el mismo orden que la pantalla.
  const viewerItems: GridItem[] = useMemo(
    () => groups.flatMap((group) => group.photos.map((p) => ({ image: p.image, number: null }))),
    [groups],
  );
  const offsets = useMemo(() => {
    const starts: number[] = [];
    groups.reduce((total, group) => {
      starts.push(total);
      return total + group.photos.length;
    }, 0);
    return starts;
  }, [groups]);

  if (unlocks.isPending) {
    return <PhotoGridSkeleton count={4} />;
  }
  if (unlocks.isError) {
    return (
      <ErrorState message={errorMessage(unlocks.error)} onRetry={() => void unlocks.refetch()} />
    );
  }
  if (groups.length === 0) {
    return (
      <EmptyState
        title="Todavía no tenés fotos"
        action={<ButtonLink to="/#eventos">Buscar mis fotos en los eventos</ButtonLink>}
      >
        Entrá a tu evento, sumá al carrito las fotos donde aparecés y pagalas juntas con Mercado
        Pago. Apenas se acredita el pago, quedan acá en calidad original y sin marca de agua.
      </EmptyState>
    );
  }

  return (
    <div className="space-y-16">
      <p className="max-w-prose text-ink-soft">
        Tus fotos en calidad original, sin marca de agua. Quedan guardadas acá: podés volver a
        bajarlas cuando quieras.
      </p>
      {groups.map((group, index) => (
        <EventPhotos
          key={group.key}
          group={group}
          onOpen={(i) => {
            setOpenIndex((offsets[index] ?? 0) + i);
          }}
        />
      ))}
      {hasNextPage && (
        <p role="status" className="text-sm text-ink-soft">
          Cargando el resto de tus fotos…
        </p>
      )}
      <PhotoViewer
        items={viewerItems}
        index={openIndex}
        onIndexChange={setOpenIndex}
        onClose={() => {
          setOpenIndex(null);
        }}
      />
    </div>
  );
}

function EventPhotos({ group, onOpen }: { group: PhotoGroup; onOpen: (index: number) => void }) {
  const { album, photos } = group;
  const title = album?.title ?? 'Otras fotos';
  const prefix = album?.title;
  const headingId = `evento-${group.key}`;

  const items: GridItem[] = useMemo(
    () =>
      photos.map((photo) => ({
        image: photo.image,
        number: null,
        caption: <PhotoActions photo={photo} prefix={prefix} />,
      })),
    [photos, prefix],
  );

  return (
    <section aria-labelledby={headingId} className="space-y-8">
      <header className="flex flex-col gap-5 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h3 id={headingId} className="text-[1.75rem] display sm:text-4xl">
            {album?.isPublic ? (
              <Link
                to={`/eventos/${album.slug}`}
                className="group inline-flex items-baseline gap-2 decoration-1 underline-offset-[6px] hover:underline"
              >
                {title}
                <ArrowRight
                  aria-hidden
                  className="size-5 shrink-0 self-center text-ink-muted transition-transform group-hover:translate-x-1 group-hover:text-ink"
                />
              </Link>
            ) : (
              title
            )}
          </h3>
          <p className="mt-2 flex flex-wrap gap-x-3 text-sm text-ink-soft">
            {album?.eventDate && <span>{formatEventDate(album.eventDate)}</span>}
            <span className="tabular-nums">{fotos(photos.length)}</span>
          </p>
        </div>
        {photos.length > 1 && <DownloadAll title={title} photos={photos} prefix={prefix} />}
      </header>
      <PhotoGrid label={`Tus fotos de ${title}`} items={items} onOpen={onOpen} />
    </section>
  );
}

/** "Descargar todas" con el avance en vivo, cancelar y reintentar las que fallaron. */
function DownloadAll({
  title,
  photos,
  prefix,
}: {
  title: string;
  photos: UnlockedImage[];
  prefix: string | undefined;
}) {
  const batch = useBatchDownload(prefix);
  const { state } = batch;
  const targets = photos.map((p) => ({ id: p.image.id, title: p.image.title }));

  if (state.status === 'running') {
    const percent = Math.round((state.done / state.total) * 100);
    return (
      <div className="w-full space-y-2 sm:w-72">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span role="status" aria-live="polite" className="font-semibold tabular-nums">
            {state.waiting
              ? 'Una pausa breve y seguimos…'
              : `Descargando ${count.format(Math.min(state.done + 1, state.total))} de ${count.format(state.total)}`}
          </span>
          <button
            type="button"
            onClick={batch.cancel}
            className="font-semibold text-ink-soft underline-offset-4 hover:text-ink hover:underline"
          >
            Cancelar
          </button>
        </div>
        <div
          role="progressbar"
          aria-label={`Descarga de ${title}`}
          aria-valuemin={0}
          aria-valuemax={state.total}
          aria-valuenow={state.done}
          className="h-1 w-full bg-paper-sunken"
        >
          <div
            className="h-full bg-ink transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${String(percent)}%` }}
          />
        </div>
      </div>
    );
  }

  if (state.status === 'finished' && state.failed.length > 0) {
    return (
      <div className="space-y-2 sm:text-right">
        <p role="alert" className="text-sm font-semibold text-danger">
          Bajamos {count.format(state.done)} de {count.format(state.total)}.{' '}
          {state.failed.length === 1
            ? 'Una no se pudo descargar.'
            : `${count.format(state.failed.length)} no se pudieron descargar.`}
        </p>
        <Button
          variant="outline"
          size="sm"
          icon={<Download aria-hidden className="size-4" />}
          onClick={() => void batch.start(state.failed)}
        >
          Reintentar las que faltan
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 sm:items-end">
      <Button
        variant="ink"
        icon={
          state.status === 'finished' ? (
            <Check aria-hidden className="size-4" />
          ) : (
            <Download aria-hidden className="size-4" />
          )
        }
        onClick={() => void batch.start(targets)}
      >
        {state.status === 'finished'
          ? 'Descargadas · bajar de nuevo'
          : `Descargar las ${count.format(photos.length)}`}
      </Button>
      <p
        className="text-xs text-ink-muted"
        role={state.status === 'cancelled' ? 'status' : undefined}
      >
        {state.status === 'cancelled'
          ? `Cancelada: bajaste ${fotos(state.done)}.`
          : 'Se bajan de a una. El navegador puede pedirte permiso para varios archivos.'}
      </p>
    </div>
  );
}

/** Debajo de cada copia: cuánto se pagó y la descarga del original. */
function PhotoActions({ photo, prefix }: { photo: UnlockedImage; prefix: string | undefined }) {
  const target = useMemo(
    () => ({ id: photo.image.id, title: photo.image.title }),
    [photo.image.id, photo.image.title],
  );
  const single = useSingleDownload(target, prefix);
  const original = useOpenOriginal();

  return (
    <div className="space-y-1.5">
      <p className="text-xs text-ink-muted">
        {photo.paidCents > 0 ? `Pagaste ${formatPrice(photo.paidCents, photo.currency)}` : 'Gratis'}
      </p>
      {single.state === 'blocked' ? (
        // El archivo no se pudo bajar directo: se abre el original para guardarlo desde ahí.
        <button
          type="button"
          onClick={() => {
            original.open(photo.image.id);
          }}
          className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold underline underline-offset-4"
        >
          <ExternalLink aria-hidden className="size-4" />
          Abrir el original para guardarlo
        </button>
      ) : (
        <button
          type="button"
          aria-label={`Descargar el original de ${photo.image.title}`}
          aria-busy={single.state === 'pending'}
          onClick={() => void single.download()}
          className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold decoration-1 underline-offset-4 hover:underline aria-busy:opacity-60"
        >
          {single.state === 'done' ? (
            <Check aria-hidden className="size-4" />
          ) : (
            <Download aria-hidden className="size-4" />
          )}
          {single.state === 'pending'
            ? 'Descargando…'
            : single.state === 'done'
              ? 'Descargada'
              : 'Descargar original'}
        </button>
      )}
      {single.state === 'error' && (
        <p role="alert" className="text-xs font-semibold text-danger">
          No se pudo descargar. Probá de nuevo en un rato.
        </p>
      )}
    </div>
  );
}
