import { createImageFieldsSchema } from '@app/shared';
import { ImageUp } from 'lucide-react';
import { type DragEvent, type SubmitEvent, useEffect, useId, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Segmented, SelectField, TextArea, TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { useToast } from '../../components/ui/toast-context';
import { errorMessage } from '../../lib/api-client';
import { type FieldErrors, focusFirstInvalid, parseValues } from '../../lib/forms';
import { parsePriceInput, usePriceFormatter } from '../../lib/money';
import { useMyAlbums } from '../albums/use-albums';
import { useUploadImage } from '../images/use-images';
import { isPriceRequired } from './price-error';
import { PriceRequiredNotice } from './price-required';
import { MAX_UPLOAD_MB, titleFromFilename, validateImageFile } from './upload-file';

/** Gratis, el precio del evento o un precio propio para esta foto. */
type Pricing = 'free' | 'event' | 'custom';

/** Subir una foto: arrastrar y soltar (o elegir), vista previa, título, precio en pesos y publicar. */
export function UploadPanel() {
  // Los eventos se piden de entrada: cuando se elige un archivo, el selector ya los tiene.
  useMyAlbums();
  const [chosen, setChosen] = useState<{ file: File; preview: string } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  // La vista previa es una URL local del archivo: se libera al cambiarlo o al salir.
  const previewRef = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );
  function replace(next: { file: File; preview: string } | null) {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = next?.preview ?? null;
    setChosen(next);
  }

  function choose(candidate: File | undefined) {
    if (!candidate) return;
    const error = validateImageFile(candidate);
    setFileError(error);
    replace(error ? null : { file: candidate, preview: URL.createObjectURL(candidate) });
  }

  return (
    <section aria-labelledby="subir" className="space-y-4">
      <h2 id="subir" className="text-[1.35rem] display">
        Subir una foto
      </h2>
      {chosen ? (
        <UploadForm
          key={chosen.preview}
          file={chosen.file}
          preview={chosen.preview}
          onDone={() => {
            replace(null);
          }}
        />
      ) : (
        <DropZone onFile={choose} error={fileError} />
      )}
    </section>
  );
}

function DropZone({
  onFile,
  error,
}: {
  onFile: (file: File | undefined) => void;
  error: string | null;
}) {
  const [dragging, setDragging] = useState(false);
  const inputId = useId();

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    onFile(event.dataTransfer.files[0]);
  }

  return (
    <div className="space-y-2">
      <label
        htmlFor={inputId}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => {
          setDragging(false);
        }}
        onDrop={onDrop}
        className={`flex cursor-pointer flex-col items-center justify-center gap-3 border border-dashed px-6 py-12 text-center has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink ${dragging ? 'border-ink bg-paper-sunken' : 'border-ink/45 bg-paper-raised hover:border-ink hover:bg-paper-sunken'}`}
      >
        <ImageUp aria-hidden className="size-10" strokeWidth={1.5} />
        <span className="text-2xl display sm:text-3xl">
          {dragging ? 'Soltala acá' : 'Arrastrá una foto acá'}
        </span>
        <span className="text-ink-soft">
          o{' '}
          <span className="font-semibold text-ink underline underline-offset-4">
            elegí un archivo
          </span>{' '}
          · JPG, PNG o WebP, hasta {MAX_UPLOAD_MB} MB
        </span>
        <input
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(event) => {
            onFile(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </label>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

/** El último evento y tipo de precio quedan elegidos para la próxima foto (se suben en tandas). */
let lastAlbumId = '';
let lastPricing: 'free' | 'custom' = 'custom';

function UploadForm({
  file,
  preview,
  onDone,
}: {
  file: File;
  preview: string;
  onDone: () => void;
}) {
  const upload = useUploadImage();
  const toast = useToast();
  const price = usePriceFormatter();
  const albums = useMyAlbums().data?.items ?? [];
  // Lo que eligió la persona, o null mientras no tocó el campo. El valor de entrada se calcula
  // en cada render: si la foto se elige antes de que carguen los eventos, igual toma el evento
  // (y su precio) apenas llegan, en vez de quedar en "Sin evento".
  const [chosenAlbumId, setAlbumId] = useState<string | null>(null);
  const albumId =
    chosenAlbumId ??
    (albums.some((a) => a.id === lastAlbumId) ? lastAlbumId : (albums[0]?.id ?? ''));
  const album = albums.find((a) => a.id === albumId);
  const eventPrice = album?.priceCents ?? null;
  // De entrada: si el evento tiene precio, la foto se vende a ese precio (lo más común).
  const [chosenPricing, setChoice] = useState<Pricing | null>(null);
  const choice: Pricing =
    chosenPricing ??
    (eventPrice === null ? lastPricing : lastPricing === 'free' ? 'free' : 'event');
  // Si cambia a un evento sin precio, "del evento" no existe: pasa a precio propio.
  const pricing: Pricing = choice === 'event' && eventPrice === null ? 'custom' : choice;
  const pricingOptions = [
    { value: 'free', label: 'Gratis' },
    ...(eventPrice === null ? [] : [{ value: 'event', label: 'Precio del evento' } as const]),
    { value: 'custom', label: 'Precio propio' },
  ] as const satisfies readonly { value: Pricing; label: string }[];
  const albumOptions = [
    ...albums.map((a) => ({ value: a.id, label: a.title })),
    { value: '', label: 'Sin evento' },
  ];
  const [errors, setErrors] = useState<FieldErrors>({});
  const sizeMb = (file.size / (1024 * 1024)).toFixed(1).replace('.', ',');

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const priceText = form.get('price');
    form.delete('price');
    form.delete('pricing');
    form.set('isPaid', String(pricing !== 'free'));
    if (form.get('description') === '') form.delete('description');

    const nextErrors: FieldErrors = {};
    if (pricing === 'custom') {
      const cents = typeof priceText === 'string' ? parsePriceInput(priceText) : null;
      if (cents === null) nextErrors.price = 'Escribí el precio en pesos, p. ej. 2000';
      else form.set('priceCents', String(cents));
    }

    const parsed = parseValues(createImageFieldsSchema, Object.fromEntries(form));
    if (!parsed.ok) Object.assign(nextErrors, parsed.errors);
    if (!parsed.ok && parsed.errors.priceCents) nextErrors.price = parsed.errors.priceCents;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      focusFirstInvalid(formEl);
      return;
    }

    form.set('file', file);
    lastAlbumId = albumId;
    lastPricing = pricing === 'free' ? 'free' : 'custom';
    upload.mutate(form, {
      onSuccess: ({ image }) => {
        toast({ message: `“${image.title}” ya está publicada.` });
        onDone();
      },
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="grid gap-6 border border-line bg-paper-raised p-4 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"
    >
      <figure className="space-y-2">
        <img
          src={preview}
          alt="Vista previa de la foto elegida"
          className="max-h-80 w-full border border-line bg-paper-sunken object-contain p-1.5"
        />
        <figcaption className="flex items-center justify-between gap-3 text-sm text-ink-soft">
          <span className="truncate">{file.name}</span>
          <span className="shrink-0 tabular-nums">{sizeMb} MB</span>
        </figcaption>
      </figure>
      <div className="space-y-5">
        <TextField
          name="title"
          label="Título"
          defaultValue={titleFromFilename(file.name)}
          maxLength={120}
          error={errors.title}
        />
        <SelectField
          name="albumId"
          label="Evento"
          value={albumId}
          options={albumOptions}
          onChange={setAlbumId}
        />
        <TextArea
          name="description"
          label="Descripción (opcional)"
          maxLength={2000}
          error={errors.description}
        />
        <Segmented
          legend="Precio"
          name="pricing"
          value={pricing}
          options={pricingOptions}
          onChange={setChoice}
        />
        {pricing === 'event' && eventPrice !== null && (
          <p className="-mt-2 text-sm text-ink-soft">
            Se vende a <strong className="text-ink tabular-nums">{price(eventPrice)}</strong>, el
            precio de “{album?.title}”. Si cambiás el precio del evento, cambia también el de esta
            foto. La vista previa pública lleva marca de agua.
          </p>
        )}
        {pricing === 'custom' && (
          <TextField
            name="price"
            label="Precio de esta foto (en pesos)"
            hint="Solo para esta foto. La vista previa pública lleva marca de agua."
            placeholder="2000"
            inputMode="decimal"
            autoComplete="off"
            className="max-w-48"
            error={errors.price}
          />
        )}
        {pricing === 'free' && (
          <p className="-mt-2 text-sm text-ink-soft">
            Cualquiera la ve sin marca de agua y descarga el original.
          </p>
        )}
        {upload.isError &&
          (isPriceRequired(upload.error) ? (
            <PriceRequiredNotice />
          ) : (
            <Notice tone="error">{errorMessage(upload.error)}</Notice>
          ))}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" pending={upload.isPending} pendingLabel="Publicando…">
            Publicar foto
          </Button>
          <Button variant="ghost" disabled={upload.isPending} onClick={onDone}>
            Cancelar
          </Button>
        </div>
      </div>
    </form>
  );
}
