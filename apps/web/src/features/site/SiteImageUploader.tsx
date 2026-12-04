import type { SiteImageSlot } from '@app/shared';
import { ImageUp } from 'lucide-react';
import { type DragEvent, type SubmitEvent, useEffect, useId, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { useToast } from '../../components/ui/toast-context';
import { errorMessage } from '../../lib/api-client';
import { focusFirstInvalid, type FieldErrors } from '../../lib/forms';
import { MAX_UPLOAD_MB, titleFromFilename, validateImageFile } from '../creator/upload-file';
import { SLOT_INFO } from './slots';
import { useUploadSiteImage } from './use-site-admin';

const ALT_MAX = 200;
const LABEL_MAX = 60;

/**
 * Agregar una foto a un lugar de la web: se arrastra o se elige, se ve cómo queda (con la
 * proporción del lugar), se describe y se sube con barra de progreso.
 */
export function SiteImageUploader({ slot, remaining }: { slot: SiteImageSlot; remaining: number }) {
  const [chosen, setChosen] = useState<{ file: File; preview: string } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  // La vista previa es una URL local: se libera al cambiar de archivo o al salir.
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

  if (chosen) {
    return (
      <UploadForm
        key={chosen.preview}
        slot={slot}
        file={chosen.file}
        preview={chosen.preview}
        onDone={() => {
          replace(null);
        }}
      />
    );
  }
  return <DropZone slot={slot} remaining={remaining} onFile={choose} error={fileError} />;
}

function DropZone({
  slot,
  remaining,
  onFile,
  error,
}: {
  slot: SiteImageSlot;
  remaining: number;
  onFile: (file: File | undefined) => void;
  error: string | null;
}) {
  const [dragging, setDragging] = useState(false);
  const inputId = useId();
  const info = SLOT_INFO[slot];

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
        className={`flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 border border-dashed px-4 py-6 text-center transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink ${dragging ? 'border-ink bg-paper-sunken' : 'border-ink/45 bg-paper-raised hover:border-ink hover:bg-paper-sunken'}`}
      >
        <ImageUp aria-hidden className="size-7" strokeWidth={1.5} />
        <span className="font-semibold">
          {dragging ? 'Soltala acá' : 'Arrastrá una foto o elegí un archivo'}
        </span>
        <span className="text-sm text-ink-soft">
          JPG, PNG o WebP, hasta {MAX_UPLOAD_MB} MB
          {remaining > 1 && ` · entran ${String(remaining)} más`}
        </span>
        <input
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label={`Agregar una foto a ${info.title}`}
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
  slot,
  file,
  preview,
  onDone,
}: {
  slot: SiteImageSlot;
  file: File;
  preview: string;
  onDone: () => void;
}) {
  const info = SLOT_INFO[slot];
  const upload = useUploadSiteImage();
  const toast = useToast();
  const [alt, setAlt] = useState('');
  const [label, setLabel] = useState(() =>
    slot === 'wall' ? titleFromFilename(file.name).slice(0, LABEL_MAX) : '',
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const percent = upload.progress === null ? 0 : Math.round(upload.progress * 100);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const next: FieldErrors = {};
    if (info.labelField?.required && label.trim() === '') {
      next.label = `Escribí ${info.labelField.label.toLowerCase()}`;
    }
    if (alt.trim().length > ALT_MAX) next.alt = `Máximo ${String(ALT_MAX)} caracteres`;
    if (label.trim().length > LABEL_MAX) next.label = `Máximo ${String(LABEL_MAX)} caracteres`;
    setErrors(next);
    if (Object.keys(next).length > 0) {
      focusFirstInvalid(form);
      return;
    }
    upload.mutate(
      { slot, alt, label: info.labelField ? label : '', file },
      {
        onSuccess: () => {
          toast({ message: `Listo: la foto ya está en “${info.title}”.` });
          onDone();
        },
      },
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="grid gap-5 border border-line bg-paper-raised p-4 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:p-5"
    >
      <figure className="space-y-2">
        {/* Vista previa con la proporción del lugar: así se ve qué parte de la foto queda. */}
        <div className="border border-line bg-paper-raised p-1.5 shadow-[0_14px_30px_-22px_oklch(0_0_0/0.55)]">
          <img
            src={preview}
            alt="Vista previa de la foto elegida"
            className={`w-full bg-paper-sunken object-cover ${info.aspect}`}
          />
        </div>
        <figcaption className="text-xs text-ink-muted">
          Así se recorta en la web. {info.hint}
        </figcaption>
      </figure>
      <div className="space-y-4">
        {info.labelField && (
          <TextField
            name="label"
            label={info.labelField.label}
            placeholder={info.labelField.placeholder}
            value={label}
            onChange={(event) => {
              setLabel(event.target.value);
            }}
            maxLength={LABEL_MAX}
            error={errors.label}
          />
        )}
        <TextField
          name="alt"
          label="Qué se ve en la foto"
          hint="Lo leen quienes usan lector de pantalla. Ej.: “Jugadora de hockey corriendo con la bocha”."
          value={alt}
          onChange={(event) => {
            setAlt(event.target.value);
          }}
          maxLength={ALT_MAX}
          error={errors.alt}
        />
        {upload.isPending && (
          <div className="space-y-1.5">
            <div
              role="progressbar"
              aria-label="Subiendo la foto"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="h-1 bg-paper-sunken"
            >
              <div
                className="h-full origin-left bg-ink transition-transform duration-200"
                style={{ transform: `scaleX(${String(percent / 100)})` }}
              />
            </div>
            <p className="text-sm text-ink-soft tabular-nums" aria-hidden>
              {percent < 100 ? `Subiendo… ${String(percent)} %` : 'Preparando la foto…'}
            </p>
          </div>
        )}
        {upload.isError && <Notice tone="error">{errorMessage(upload.error)}</Notice>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" pending={upload.isPending} pendingLabel="Subiendo…">
            Poner en la web
          </Button>
          <Button variant="ghost" disabled={upload.isPending} onClick={onDone}>
            Cancelar
          </Button>
        </div>
      </div>
    </form>
  );
}
