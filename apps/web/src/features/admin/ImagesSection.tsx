import type { AdminImage, ImageStatus } from '@app/shared';
import { ExternalLink, Search } from 'lucide-react';
import { type SubmitEvent, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { SelectField, TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { errorMessage } from '../../lib/api-client';
import { usePriceFormatter } from '../../lib/money';
import type { ImageFilters } from './admin-api';
import { Chip, FilterBar, LoadMore, NoteDialog, SheetSkeleton } from './AdminKit';
import { formatDateTime, IMAGE_STATUS } from './labels';
import { useAdminImages, useAdminOpenOriginal, useModerateImage } from './use-admin';

type StatusFilter = ImageStatus | 'ALL' | 'REPORTED';

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'Todas' },
  { value: 'REPORTED', label: 'Con denuncias abiertas' },
  { value: 'PUBLISHED', label: 'Publicadas' },
  { value: 'HIDDEN', label: 'Ocultas' },
  { value: 'REMOVED', label: 'Retiradas' },
] as const satisfies readonly { value: StatusFilter; label: string }[];

function toFilters(status: StatusFilter, q: string): ImageFilters {
  return {
    q: q || undefined,
    ...(status === 'REPORTED' ? { reported: true } : status !== 'ALL' && { status }),
  };
}

/** Todas las fotos del sitio, con filtros, para retirar o restaurar. */
export function ImagesSection() {
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [q, setQ] = useState('');
  const images = useAdminImages(toFilters(status, q));
  const [moderating, setModerating] = useState<AdminImage | null>(null);
  const items = images.data?.pages.flatMap((page) => page.items) ?? [];

  function onSearch(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('q');
    setQ(typeof value === 'string' ? value.trim() : '');
  }

  return (
    <section aria-labelledby="fotos" className="space-y-5">
      <h2 id="fotos" className="sr-only">
        Fotos
      </h2>
      <FilterBar>
        <form onSubmit={onSearch} role="search" className="flex items-end gap-2">
          <TextField
            name="q"
            type="search"
            label="Buscar"
            placeholder="Título o @usuario"
            defaultValue={q}
            className="w-64 max-w-[calc(100vw-7rem)]"
          />
          <Button type="submit" variant="ink" icon={<Search aria-hidden className="size-4" />}>
            <span className="sr-only sm:not-sr-only">Buscar</span>
          </Button>
        </form>
        <SelectField
          name="image-status"
          label="Estado"
          value={status}
          options={STATUS_OPTIONS}
          onChange={setStatus}
        />
      </FilterBar>

      {images.isPending ? (
        <SheetSkeleton />
      ) : images.isError ? (
        <ErrorState message={errorMessage(images.error)} onRetry={() => void images.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title="No hay fotos">Probá con otro filtro o búsqueda.</EmptyState>
      ) : (
        <>
          <ul className="border-t border-line" aria-busy={images.isPlaceholderData}>
            {items.map((image) => (
              <ImageRow
                key={image.id}
                image={image}
                onModerate={() => {
                  setModerating(image);
                }}
              />
            ))}
          </ul>
          <LoadMore
            hasMore={images.hasNextPage}
            pending={images.isFetchingNextPage}
            onClick={() => void images.fetchNextPage()}
          />
        </>
      )}

      <ModerateDialog
        image={moderating}
        onClose={() => {
          setModerating(null);
        }}
      />
    </section>
  );
}

function ImageRow({ image, onModerate }: { image: AdminImage; onModerate: () => void }) {
  const original = useAdminOpenOriginal();
  const price = usePriceFormatter();
  const removed = image.status === 'REMOVED';

  return (
    <li className="grid grid-cols-[5rem_minmax(0,1fr)] gap-x-4 gap-y-3 border-b border-rule py-4 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:items-center">
      {image.thumbUrl ? (
        <img
          src={image.thumbUrl}
          alt=""
          loading="lazy"
          className={`aspect-[3/2] w-full bg-paper-sunken object-cover ${removed ? 'opacity-50 grayscale' : ''}`}
        />
      ) : (
        <span className="aspect-[3/2] w-full bg-paper-sunken" />
      )}
      <div className="min-w-0 space-y-1.5">
        <p className="truncate font-semibold">{image.title}</p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-ink-soft">
          <Chip {...IMAGE_STATUS[image.status]} />
          {image.openReports > 0 && (
            <Chip
              label={`${String(image.openReports)} ${image.openReports === 1 ? 'denuncia' : 'denuncias'}`}
              className="bg-danger-soft text-danger"
            />
          )}
          {image.isPaid ? (
            <span className="inline-flex h-6 items-center border border-line bg-ticket px-2 text-xs font-semibold text-night tabular-nums">
              {image.priceCents === null ? 'Sin precio' : price(image.priceCents)}
            </span>
          ) : (
            <span className="font-semibold text-ink">Gratis</span>
          )}
          <span>
            @{image.creator.handle}
            {!image.creator.isActive && (
              <span className="ml-1 font-semibold text-danger">(suspendido)</span>
            )}
          </span>
          <span className="tabular-nums">
            {image.unlockCount} {image.unlockCount === 1 ? 'venta' : 'ventas'}
          </span>
          <span className="tabular-nums">{formatDateTime(image.createdAt)}</span>
        </p>
      </div>
      <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-1 sm:justify-end">
        <Button
          variant="ghost"
          size="sm"
          pending={original.isPending}
          icon={<ExternalLink aria-hidden className="size-4" />}
          onClick={() => {
            original.open(image.id);
          }}
        >
          Ver original
        </Button>
        <Button variant={removed ? 'outline' : 'danger'} size="sm" onClick={onModerate}>
          {removed ? 'Restaurar' : 'Retirar'}
        </Button>
      </div>
      {original.error && (
        <div className="col-span-full">
          <Notice tone="error">{errorMessage(original.error)}</Notice>
        </div>
      )}
    </li>
  );
}

function ModerateDialog({ image, onClose }: { image: AdminImage | null; onClose: () => void }) {
  const moderate = useModerateImage();
  const toast = useToast();
  const restore = image?.status === 'REMOVED';

  return (
    <NoteDialog
      open={image !== null}
      title={restore ? '¿Restaurar la foto?' : '¿Retirar la foto?'}
      confirmLabel={restore ? 'Restaurar' : 'Retirar foto'}
      danger={!restore}
      pending={moderate.isPending}
      error={moderate.error}
      onClose={() => {
        moderate.reset();
        onClose();
      }}
      onConfirm={(note) => {
        if (!image) return;
        moderate.mutate(
          { imageId: image.id, input: { action: restore ? 'restore' : 'remove', note } },
          {
            onSuccess: () => {
              toast({
                tone: 'info',
                message: restore
                  ? `“${image.title}” quedó oculta: el fotógrafo decide si la vuelve a publicar.`
                  : `Retiraste “${image.title}”.`,
              });
              onClose();
            },
          },
        );
      }}
    >
      {image && (
        <p>
          {restore
            ? `“${image.title}” vuelve como oculta. El fotógrafo puede publicarla de nuevo y quienes la compraron la vuelven a ver.`
            : `“${image.title}” deja de verse en el sitio, también para quienes la compraron. El fotógrafo no puede volver a publicarla.`}
        </p>
      )}
    </NoteDialog>
  );
}
