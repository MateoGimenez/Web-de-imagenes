import type { PublicImage } from '@app/shared';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { Alert } from '../components/form';
import { useMe } from '../features/auth/use-auth';
import { canOpenOriginal, priceLabel } from '../features/images/price';
import { useCreator, useGallery, useOpenOriginal } from '../features/images/use-images';
import { formatCoins } from '../features/wallet/format';
import { useUnlockImage } from '../features/wallet/use-wallet';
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
  const unlock = useUnlockImage();
  const isLoggedIn = Boolean(useMe().data?.user);

  if (gallery.isPending) return <p className="text-neutral-500">Cargando imágenes…</p>;
  if (gallery.isError) return <Alert tone="error">{errorMessage(gallery.error)}</Alert>;

  const images = gallery.data.pages.flatMap((page) => page.items);
  if (images.length === 0) return <p className="text-neutral-500">Todavía no hay imágenes.</p>;

  return (
    <div className="space-y-4">
      {original.error && <Alert tone="error">{errorMessage(original.error)}</Alert>}
      <UnlockFeedback unlock={unlock} />
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {images.map((image) => (
          <GalleryItem
            key={image.id}
            image={image}
            onOpenOriginal={() => {
              original.open(image.id);
            }}
            pending={original.isPending}
            unlockAction={
              isLoggedIn ? (
                <UnlockButton
                  image={image}
                  pending={unlock.isPending && unlock.variables === image.id}
                  disabled={unlock.isPending}
                  onUnlock={() => {
                    unlock.mutate(image.id);
                  }}
                />
              ) : (
                <Link
                  to="/ingresar"
                  className="block w-full rounded-lg border border-neutral-300 px-3 py-1.5 text-center text-sm"
                >
                  Ingresá para desbloquear
                </Link>
              )
            }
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
  unlockAction,
}: {
  image: PublicImage;
  onOpenOriginal: () => void;
  pending: boolean;
  unlockAction: ReactNode;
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
          unlockAction
        )}
      </div>
    </li>
  );
}

function UnlockButton({
  image,
  pending,
  disabled,
  onUnlock,
}: {
  image: PublicImage;
  pending: boolean;
  disabled: boolean;
  onUnlock: () => void;
}) {
  const price = formatCoins(image.priceCoins ?? 0);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        // Se gastan coins: se pide confirmación (el diseño final llega en la etapa 6).
        if (window.confirm(`¿Desbloquear "${image.title}" por ${price}?`)) onUnlock();
      }}
      className="w-full rounded-lg border border-neutral-900 px-3 py-1.5 text-sm font-medium disabled:opacity-60"
    >
      {pending ? 'Desbloqueando…' : `Desbloquear por ${price}`}
    </button>
  );
}

/** Resultado del último desbloqueo: éxito, falta de saldo (con link para comprar) u otro error. */
function UnlockFeedback({ unlock }: { unlock: ReturnType<typeof useUnlockImage> }) {
  if (unlock.isSuccess) {
    return (
      <Alert tone="success">
        {unlock.data.alreadyUnlocked
          ? 'Ya tenías esta imagen desbloqueada.'
          : `¡Desbloqueada! Te quedan ${formatCoins(unlock.data.balanceCoins)}.`}
      </Alert>
    );
  }
  if (!unlock.isError) return null;
  const needsCoins = unlock.error instanceof ApiError && unlock.error.code === 'INSUFFICIENT_COINS';
  return (
    <Alert tone="error">
      {errorMessage(unlock.error)}
      {needsCoins && (
        <>
          {' '}
          <Link to="/cuenta" className="font-medium underline">
            Comprar coins
          </Link>
        </>
      )}
    </Alert>
  );
}
