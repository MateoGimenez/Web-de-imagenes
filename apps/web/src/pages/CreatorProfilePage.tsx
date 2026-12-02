import type { PublicImage } from '@app/shared';
import { useParams } from 'react-router';
import { Alert } from '../components/form';
import { canOpenOriginal, priceLabel } from '../features/images/price';
import { useCreator, useGallery, useOpenOriginal } from '../features/images/use-images';
import { ApiError, errorMessage } from '../lib/api-client';
import { NotFoundPage } from './NotFoundPage';

/** Perfil público de un creador con su galería. Diseño definitivo: etapa 6. */
export function CreatorProfilePage() {
  const { handle = '' } = useParams();
  const creator = useCreator(handle);

  if (creator.isPending) return <p className="text-neutral-500">Cargando…</p>;
  if (creator.error instanceof ApiError && creator.error.status === 404) return <NotFoundPage />;
  if (creator.isError) return <Alert tone="error">{errorMessage(creator.error)}</Alert>;

  const profile = creator.data.creator;
  return (
    <section className="space-y-6">
      <header className="overflow-hidden rounded-2xl bg-white shadow-sm">
        {profile.coverUrl && (
          <img src={profile.coverUrl} alt="" className="h-40 w-full object-cover sm:h-56" />
        )}
        <div className="flex items-center gap-4 p-6">
          {profile.avatarUrl && (
            <img
              src={profile.avatarUrl}
              alt=""
              className="size-16 shrink-0 rounded-full object-cover"
            />
          )}
          <div>
            <h1 className="text-2xl font-semibold">{profile.displayName}</h1>
            <p className="text-neutral-500">
              @{profile.handle} · {profile.imageCount} imágenes
            </p>
            {profile.bio && <p className="mt-2 whitespace-pre-line">{profile.bio}</p>}
          </div>
        </div>
      </header>
      <Gallery handle={handle} />
    </section>
  );
}

function Gallery({ handle }: { handle: string }) {
  const gallery = useGallery(handle);
  const original = useOpenOriginal();

  if (gallery.isPending) return <p className="text-neutral-500">Cargando imágenes…</p>;
  if (gallery.isError) return <Alert tone="error">{errorMessage(gallery.error)}</Alert>;

  const images = gallery.data.pages.flatMap((page) => page.items);
  if (images.length === 0) return <p className="text-neutral-500">Todavía no hay imágenes.</p>;

  return (
    <div className="space-y-4">
      {original.error && <Alert tone="error">{errorMessage(original.error)}</Alert>}
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {images.map((image) => (
          <GalleryItem
            key={image.id}
            image={image}
            onOpenOriginal={() => {
              original.open(image.id);
            }}
            pending={original.isPending}
          />
        ))}
      </ul>
      {gallery.hasNextPage && (
        <button
          type="button"
          onClick={() => void gallery.fetchNextPage()}
          disabled={gallery.isFetchingNextPage}
          className="mx-auto block rounded-lg border border-neutral-300 px-4 py-2 disabled:opacity-60"
        >
          {gallery.isFetchingNextPage ? 'Cargando…' : 'Ver más'}
        </button>
      )}
    </div>
  );
}

function GalleryItem({
  image,
  onOpenOriginal,
  pending,
}: {
  image: PublicImage;
  onOpenOriginal: () => void;
  pending: boolean;
}) {
  return (
    <li className="overflow-hidden rounded-xl bg-white shadow-sm">
      <img
        src={image.thumbUrl}
        alt={image.title}
        loading="lazy"
        className="aspect-square w-full object-cover"
      />
      <div className="space-y-2 p-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="truncate font-medium">{image.title}</h2>
          <span className="shrink-0 text-sm text-neutral-600">{priceLabel(image)}</span>
        </div>
        {canOpenOriginal(image) ? (
          <button
            type="button"
            onClick={onOpenOriginal}
            disabled={pending}
            className="w-full rounded-lg bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-60"
          >
            Ver original
          </button>
        ) : (
          <button
            type="button"
            disabled
            title="Los desbloqueos con coins llegan en la etapa 4"
            className="w-full rounded-lg border border-neutral-300 px-3 py-1.5 text-sm text-neutral-500"
          >
            Desbloquear (próximamente)
          </button>
        )}
      </div>
    </li>
  );
}
