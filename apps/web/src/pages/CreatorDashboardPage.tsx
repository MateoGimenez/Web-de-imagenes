import { type CreatorImage, createImageFieldsSchema, type ImageStatus } from '@app/shared';
import { type SubmitEvent, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Alert, SubmitButton, TextField } from '../components/form';
import { useMe } from '../features/auth/use-auth';
import { priceLabel } from '../features/images/price';
import {
  useDeleteImage,
  useMyImages,
  useOpenOriginal,
  useUpdateImage,
  useUploadImage,
} from '../features/images/use-images';
import { errorMessage } from '../lib/api-client';
import { type FieldErrors, parseValues } from '../lib/forms';

const STATUS_LABELS: Record<ImageStatus, string> = {
  PROCESSING: 'Procesando',
  PUBLISHED: 'Publicada',
  HIDDEN: 'Oculta',
  REMOVED: 'Eliminada',
};

/** Panel del creador: subir, editar precio, ocultar y borrar imágenes. Diseño: etapa 6. */
export function CreatorDashboardPage() {
  const { data } = useMe();
  const handle = data?.user?.creatorHandle;

  if (!handle) {
    return (
      <section className="mx-auto max-w-lg space-y-4">
        <h1 className="text-2xl font-semibold">Panel de creador</h1>
        <p>
          Primero activá tu perfil de creador desde{' '}
          <Link to="/cuenta" className="underline">
            Mi cuenta
          </Link>
          .
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold">Panel de creador</h1>
        <Link to={`/c/${handle}`} className="underline">
          Ver mi perfil público
        </Link>
      </div>
      <UploadForm />
      <MyImages />
    </section>
  );
}

function UploadForm() {
  const upload = useUploadImage();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [isPaid, setIsPaid] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    // Si es gratis, el precio no se manda.
    if (!isPaid || form.get('priceCoins') === '') form.delete('priceCoins');

    const file = form.get('file');
    const parsed = parseValues(createImageFieldsSchema, Object.fromEntries(form));
    const nextErrors: FieldErrors = parsed.ok ? {} : { ...parsed.errors };
    if (!(file instanceof File) || file.size === 0) nextErrors.file = 'Elegí una imagen';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    upload.mutate(form, {
      onSuccess: () => {
        formRef.current?.reset();
        setIsPaid(false);
      },
    });
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      noValidate
      className="max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-sm"
    >
      <h2 className="text-lg font-semibold">Subir imagen</h2>
      <label className="block space-y-1">
        <span className="text-sm font-medium">Archivo (JPG, PNG o WebP)</span>
        <input
          name="file"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-invalid={errors.file ? true : undefined}
          className="block w-full text-sm"
        />
        {errors.file && <span className="text-sm text-red-600">{errors.file}</span>}
      </label>
      <TextField name="title" label="Título" error={errors.title} />
      <TextField name="description" label="Descripción (opcional)" error={errors.description} />
      <label className="flex items-center gap-2">
        <input
          name="isPaid"
          type="checkbox"
          value="true"
          checked={isPaid}
          onChange={(event) => {
            setIsPaid(event.target.checked);
          }}
        />
        <span>Es de pago (se desbloquea con coins)</span>
      </label>
      {isPaid && <PriceField error={errors.priceCoins} />}
      {upload.isError && <Alert tone="error">{errorMessage(upload.error)}</Alert>}
      {upload.isSuccess && <Alert tone="success">¡Imagen publicada!</Alert>}
      <SubmitButton pending={upload.isPending}>Subir</SubmitButton>
    </form>
  );
}

function PriceField({ error }: { error: string | undefined }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">Precio en coins</span>
      <input
        name="priceCoins"
        type="number"
        min={1}
        step={1}
        inputMode="numeric"
        aria-invalid={error ? true : undefined}
        className="w-40 rounded-lg border border-neutral-300 bg-white px-3 py-2 aria-invalid:border-red-500"
      />
      {error && <span className="block text-sm text-red-600">{error}</span>}
    </label>
  );
}

function MyImages() {
  const images = useMyImages();

  if (images.isPending) return <p className="text-neutral-500">Cargando tus imágenes…</p>;
  if (images.isError) return <Alert tone="error">{errorMessage(images.error)}</Alert>;
  if (images.data.items.length === 0) {
    return <p className="text-neutral-500">Todavía no subiste imágenes.</p>;
  }

  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold">Mis imágenes</h2>
      <ul className="space-y-3">
        {images.data.items.map((image) => (
          <ImageRow key={image.id} image={image} />
        ))}
      </ul>
    </div>
  );
}

function ImageRow({ image }: { image: CreatorImage }) {
  const update = useUpdateImage();
  const remove = useDeleteImage();
  const original = useOpenOriginal();
  const [price, setPrice] = useState(String(image.priceCoins ?? ''));
  const error = update.error ?? remove.error ?? original.error;
  const busy = update.isPending || remove.isPending;

  const priceNumber = Number(price);
  const priceIsValid = Number.isInteger(priceNumber) && priceNumber > 0;

  return (
    <li className="flex flex-col gap-4 rounded-2xl bg-white p-4 shadow-sm sm:flex-row">
      <img
        src={image.thumbUrl}
        alt={image.title}
        className="size-28 shrink-0 rounded-lg object-cover"
      />
      <div className="min-w-0 flex-1 space-y-3">
        <div>
          <h3 className="truncate font-medium">{image.title}</h3>
          <p className="text-sm text-neutral-500">
            {STATUS_LABELS[image.status]} · {priceLabel(image)} · {image.unlockCount} desbloqueos
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-2">
            <span>Precio</span>
            <input
              type="number"
              min={1}
              step={1}
              value={price}
              onChange={(event) => {
                setPrice(event.target.value);
              }}
              className="w-24 rounded-lg border border-neutral-300 px-2 py-1"
            />
          </label>
          <ActionButton
            disabled={busy || !priceIsValid}
            onClick={() => {
              update.mutate({ id: image.id, input: { isPaid: true, priceCoins: priceNumber } });
            }}
          >
            {image.isPaid ? 'Guardar precio' : 'Pasar a pago'}
          </ActionButton>
          {image.isPaid && (
            <ActionButton
              disabled={busy}
              onClick={() => {
                update.mutate({ id: image.id, input: { isPaid: false } });
              }}
            >
              Hacer gratis
            </ActionButton>
          )}
          <ActionButton
            disabled={busy}
            onClick={() => {
              const status = image.status === 'HIDDEN' ? 'PUBLISHED' : 'HIDDEN';
              update.mutate({ id: image.id, input: { status } });
            }}
          >
            {image.status === 'HIDDEN' ? 'Publicar' : 'Ocultar'}
          </ActionButton>
          <ActionButton
            disabled={original.isPending}
            onClick={() => {
              original.open(image.id);
            }}
          >
            Ver original
          </ActionButton>
          <ActionButton
            danger
            disabled={busy}
            onClick={() => {
              if (window.confirm(`¿Borrar "${image.title}"? No se puede deshacer.`)) {
                remove.mutate(image.id);
              }
            }}
          >
            Borrar
          </ActionButton>
        </div>
        {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      </div>
    </li>
  );
}

function ActionButton({
  children,
  onClick,
  disabled,
  danger = false,
}: {
  children: string;
  onClick: () => void;
  disabled: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-lg border px-3 py-1 disabled:opacity-50 ${
        danger ? 'border-red-300 text-red-700' : 'border-neutral-300'
      }`}
    >
      {children}
    </button>
  );
}
