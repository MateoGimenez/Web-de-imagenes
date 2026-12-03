import { createImageFieldsSchema } from '@app/shared';
import { ImageUp } from 'lucide-react';
import { type DragEvent, type SubmitEvent, useEffect, useId, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Segmented, TextArea, TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { useToast } from '../../components/ui/toast-context';
import { errorMessage } from '../../lib/api-client';
import { type FieldErrors, parseValues } from '../../lib/forms';
import { useUploadImage } from '../images/use-images';
import { MAX_UPLOAD_MB, titleFromFilename, validateImageFile } from './upload-file';

type Pricing = 'free' | 'paid';
const PRICING_OPTIONS = [
  { value: 'free', label: 'Gratis' },
  { value: 'paid', label: 'De pago' },
] as const;

/** Subir una foto: arrastrar y soltar (o elegir), vista previa, título, precio y publicar. */
export function UploadPanel() {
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
      <h2 id="subir" className="text-xl font-bold">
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
        className={`flex cursor-pointer flex-col items-center justify-center gap-3 border-[3px] border-dashed px-6 py-12 text-center transition-colors has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-club ${dragging ? 'border-club bg-club-soft' : 'border-ink hover:bg-paper-sunken'}`}
      >
        <ImageUp aria-hidden className="size-10" strokeWidth={1.5} />
        <span className="text-3xl display sm:text-4xl">
          {dragging ? 'Soltala acá' : 'Arrastrá una foto acá'}
        </span>
        <span className="text-ink-soft">
          o <span className="font-semibold text-club underline">elegí un archivo</span> · JPG, PNG o
          WebP, hasta {MAX_UPLOAD_MB} MB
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
  const [pricing, setPricing] = useState<Pricing>('free');
  const [errors, setErrors] = useState<FieldErrors>({});
  const sizeMb = (file.size / (1024 * 1024)).toFixed(1).replace('.', ',');

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set('isPaid', String(pricing === 'paid'));
    if (pricing === 'free' || form.get('priceCoins') === '') form.delete('priceCoins');
    if (form.get('description') === '') form.delete('description');

    const parsed = parseValues(createImageFieldsSchema, Object.fromEntries(form));
    setErrors(parsed.ok ? {} : parsed.errors);
    if (!parsed.ok) return;

    form.set('file', file);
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
      className="grid gap-6 border-[3px] border-ink p-4 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"
    >
      <figure className="space-y-2">
        <img
          src={preview}
          alt="Vista previa de la foto elegida"
          className="max-h-80 w-full bg-paper-sunken object-contain"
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
          options={PRICING_OPTIONS}
          onChange={setPricing}
        />
        {pricing === 'paid' && (
          <TextField
            name="priceCoins"
            type="number"
            label="Precio en coins"
            hint="Número entero. La vista previa pública lleva marca de agua."
            inputMode="numeric"
            min={1}
            step={1}
            className="max-w-40"
            error={errors.priceCoins}
          />
        )}
        {upload.isError && <Notice tone="error">{errorMessage(upload.error)}</Notice>}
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
