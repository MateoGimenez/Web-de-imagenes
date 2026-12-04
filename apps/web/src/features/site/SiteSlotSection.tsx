import { SITE_IMAGE_LIMITS, type SiteImage, type SiteImageSlot } from '@app/shared';
import { ArrowDown, ArrowUp, ExternalLink, Trash2 } from 'lucide-react';
import { type ReactNode, type SubmitEvent, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { useToast } from '../../components/ui/toast-context';
import { errorMessage } from '../../lib/api-client';
import type { FieldErrors } from '../../lib/forms';
import { SiteImageUploader } from './SiteImageUploader';
import { fromStock } from './site-images';
import { SLOT_INFO } from './slots';
import { useDeleteSiteImage, useReorderSiteImages, useUpdateSiteImage } from './use-site-admin';

/** Un lugar de la web: sus fotos (en orden), el cupo y para agregar más. */
export function SiteSlotSection({ slot, images }: { slot: SiteImageSlot; images: SiteImage[] }) {
  const info = SLOT_INFO[slot];
  const limit = SITE_IMAGE_LIMITS[slot];
  const full = images.length >= limit;
  const reorder = useReorderSiteImages();
  const [announcement, setAnnouncement] = useState('');
  const [deleting, setDeleting] = useState<SiteImage | null>(null);
  const headingId = `lugar-${slot}`;

  function move(index: number, step: -1 | 1) {
    const target = index + step;
    const current = images[index];
    if (!current || target < 0 || target >= images.length) return;
    const next = [...images];
    next.splice(index, 1);
    next.splice(target, 0, current);
    const changes = next
      .map((image, i) => ({ id: image.id, sortOrder: i * 10, before: image.sortOrder }))
      .filter((change) => change.sortOrder !== change.before)
      .map(({ id, sortOrder }) => ({ id, sortOrder }));
    reorder.mutate(changes, {
      onSuccess: () => {
        setAnnouncement(`Foto movida al lugar ${String(target + 1)} de ${String(images.length)}.`);
      },
      onSettled: () => {
        // El botón que se usó sigue con el foco; si quedó en una punta (deshabilitado), el otro.
        requestAnimationFrame(() => {
          const edge = step === -1 ? target === 0 : target === images.length - 1;
          const same = step === -1 ? 'antes' : 'despues';
          const other = step === -1 ? 'despues' : 'antes';
          const id = edge ? other : same;
          document.getElementById(`${current.id}-${id}`)?.focus();
        });
      },
    });
  }

  return (
    <section
      id={`web-${slot}`}
      aria-labelledby={headingId}
      className="scroll-mt-24 space-y-5 border-t border-line pt-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
        <div className="max-w-2xl space-y-1.5">
          <h3 id={headingId} className="text-[1.35rem] display">
            {info.title}
          </h3>
          <p className="text-ink-soft">{info.where}</p>
          <p className="text-sm text-ink-muted">{info.hint}</p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <Quota used={images.length} limit={limit} />
          {info.href && (
            <Link
              to={info.href}
              target="_blank"
              className="inline-flex items-center gap-1.5 text-sm font-semibold underline underline-offset-4"
            >
              Ver en la web
              <ExternalLink aria-hidden className="size-3.5" />
              <span className="sr-only">(se abre en otra pestaña)</span>
            </Link>
          )}
        </div>
      </div>

      {images.length === 0 ? (
        <FallbackPreview slot={slot} />
      ) : (
        <ol className="grid gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
          {images.map((image, index) => (
            <SiteImageCard
              key={image.id}
              image={image}
              position={index + 1}
              total={images.length}
              moving={reorder.isPending}
              onMove={(step) => {
                move(index, step);
              }}
              onDelete={() => {
                setDeleting(image);
              }}
            />
          ))}
        </ol>
      )}
      {reorder.isError && <Notice tone="error">{errorMessage(reorder.error)}</Notice>}
      <p role="status" className="sr-only">
        {announcement}
      </p>

      {full ? (
        <p className="border-y border-line bg-paper-sunken px-3 py-2.5 text-sm text-ink-soft">
          {limit === 1
            ? 'Este lugar lleva una sola foto. Para cambiarla, sacá la actual y subí otra.'
            : `Este lugar está completo (${String(limit)} de ${String(limit)}). Sacá una foto para subir otra.`}
        </p>
      ) : (
        <SiteImageUploader slot={slot} remaining={limit - images.length} />
      )}

      <DeleteDialog
        image={deleting}
        slot={slot}
        isLast={images.length === 1}
        onClose={() => {
          setDeleting(null);
        }}
      />
    </section>
  );
}

/** "3 de 12" con una barrita: cuánto lugar queda. */
function Quota({ used, limit }: { used: number; limit: number }) {
  return (
    <div className="w-40">
      <p className="text-sm font-semibold tabular-nums">
        {used} de {limit} {limit === 1 ? 'foto' : 'fotos'}
      </p>
      <div aria-hidden className="mt-1.5 flex h-1 gap-px">
        {Array.from({ length: limit }, (_, i) => (
          <span key={i} className={`flex-1 ${i < used ? 'bg-ink' : 'bg-line'}`} />
        ))}
      </div>
    </div>
  );
}

/** Lugar vacío: se muestra lo que ve hoy la gente (las fotos de muestra), apagado. */
function FallbackPreview({ slot }: { slot: SiteImageSlot }) {
  const info = SLOT_INFO[slot];
  const photos = info.fallback.map(fromStock).slice(0, 4);
  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold">
        Todavía no pusiste fotos acá: la web muestra estas fotos de muestra.
      </p>
      <ul aria-label="Fotos de muestra que se ven hoy" className="flex flex-wrap gap-3">
        {photos.map((photo) => (
          <li key={photo.key} className="w-32">
            <div className="border border-dashed border-line p-1 opacity-60 grayscale">
              <img
                src={photo.src}
                alt={photo.alt}
                loading="lazy"
                decoding="async"
                className={`w-full bg-paper-sunken object-cover ${info.aspect}`}
              />
            </div>
            {info.labelField && photo.label && (
              <p className="mt-1 truncate text-xs text-ink-muted">{photo.label}</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function SiteImageCard({
  image,
  position,
  total,
  moving,
  onMove,
  onDelete,
}: {
  image: SiteImage;
  position: number;
  total: number;
  moving: boolean;
  onMove: (step: -1 | 1) => void;
  onDelete: () => void;
}) {
  const info = SLOT_INFO[image.slot];
  return (
    <li className="min-w-0 space-y-3">
      {/* La copia como se ve en la web: marco blanco y la proporción del lugar. */}
      <div className="border border-line bg-paper-raised p-1.5 shadow-[0_14px_30px_-22px_oklch(0_0_0/0.55)] sm:p-2">
        <img
          src={image.url}
          alt={image.alt}
          loading="lazy"
          decoding="async"
          className={`w-full bg-paper-sunken object-cover ${info.aspect}`}
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-ink-muted tabular-nums">
          {String(position).padStart(2, '0')} / {String(total).padStart(2, '0')}
        </span>
        <span className="flex gap-1">
          {total > 1 && (
            <>
              <IconButton
                id={`${image.id}-antes`}
                label={`Mover antes (está en el lugar ${String(position)} de ${String(total)})`}
                disabled={position === 1}
                busy={moving}
                onClick={() => {
                  onMove(-1);
                }}
              >
                <ArrowUp aria-hidden className="size-4" />
              </IconButton>
              <IconButton
                id={`${image.id}-despues`}
                label={`Mover después (está en el lugar ${String(position)} de ${String(total)})`}
                disabled={position === total}
                busy={moving}
                onClick={() => {
                  onMove(1);
                }}
              >
                <ArrowDown aria-hidden className="size-4" />
              </IconButton>
            </>
          )}
          <IconButton label="Sacar de la web" onClick={onDelete} danger>
            <Trash2 aria-hidden className="size-4" />
          </IconButton>
        </span>
      </div>
      <DetailsForm key={`${image.alt}|${image.label ?? ''}`} image={image} />
    </li>
  );
}

function IconButton({
  id,
  label,
  disabled = false,
  busy = false,
  danger = false,
  onClick,
  children,
}: {
  id?: string;
  label: string;
  disabled?: boolean;
  busy?: boolean;
  danger?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      id={id}
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      aria-disabled={busy || undefined}
      onClick={busy ? undefined : onClick}
      className={`grid size-10 place-items-center border border-line bg-paper-raised transition-colors disabled:opacity-35 aria-disabled:opacity-60 ${danger ? 'text-danger hover:border-danger hover:bg-danger-soft' : 'text-ink hover:border-ink hover:bg-paper-sunken'}`}
    >
      {children}
    </button>
  );
}

/** Texto de la foto (descripción y etiqueta). "Guardar" aparece solo si cambió algo. */
function DetailsForm({ image }: { image: SiteImage }) {
  const info = SLOT_INFO[image.slot];
  const update = useUpdateSiteImage();
  const toast = useToast();
  const [alt, setAlt] = useState(image.alt);
  const [label, setLabel] = useState(image.label ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const dirty =
    alt.trim() !== image.alt || (info.labelField && label.trim() !== (image.label ?? ''));

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (info.labelField?.required && label.trim() === '') {
      setErrors({ label: `Escribí ${info.labelField.label.toLowerCase()}` });
      return;
    }
    setErrors({});
    update.mutate(
      {
        id: image.id,
        input: {
          alt: alt.trim(),
          ...(info.labelField && { label: label.trim() === '' ? null : label.trim() }),
        },
      },
      {
        onSuccess: () => {
          toast({ message: 'Texto guardado.' });
        },
      },
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-3">
      {info.labelField && (
        <TextField
          name="label"
          label={info.labelField.label}
          placeholder={info.labelField.placeholder}
          value={label}
          onChange={(event) => {
            setLabel(event.target.value);
          }}
          maxLength={60}
          error={errors.label}
        />
      )}
      <TextField
        name="alt"
        label="Qué se ve en la foto"
        value={alt}
        onChange={(event) => {
          setAlt(event.target.value);
        }}
        maxLength={200}
        {...(alt.trim() === '' && {
          hint: 'Sin descripción: los lectores de pantalla no van a saber qué muestra.',
        })}
      />
      {update.isError && <Notice tone="error">{errorMessage(update.error)}</Notice>}
      {dirty && (
        <div className="flex gap-2">
          <Button type="submit" size="sm" pending={update.isPending} pendingLabel="Guardando…">
            Guardar texto
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setAlt(image.alt);
              setLabel(image.label ?? '');
              setErrors({});
            }}
          >
            Deshacer
          </Button>
        </div>
      )}
    </form>
  );
}

function DeleteDialog({
  image,
  slot,
  isLast,
  onClose,
}: {
  image: SiteImage | null;
  slot: SiteImageSlot;
  isLast: boolean;
  onClose: () => void;
}) {
  const remove = useDeleteSiteImage();
  const toast = useToast();
  const info = SLOT_INFO[slot];
  return (
    <Dialog
      open={image !== null}
      onClose={() => {
        remove.reset();
        onClose();
      }}
      title="¿Sacar esta foto de la web?"
      size="sm"
    >
      {image && (
        <>
          <img
            src={image.url}
            alt=""
            className={`w-40 border border-line bg-paper-sunken object-cover p-1 ${info.aspect}`}
          />
          <p>
            Deja de verse en “{info.title}” y se borra del servidor. No se puede deshacer.
            {isLast && ' Como es la única, en ese lugar vuelven a verse las fotos de muestra.'}
          </p>
          {remove.isError && <Notice tone="error">{errorMessage(remove.error)}</Notice>}
          <div className="flex flex-wrap gap-3">
            <Button
              variant="danger"
              pending={remove.isPending}
              pendingLabel="Sacando…"
              onClick={() => {
                remove.mutate(image.id, {
                  onSuccess: () => {
                    toast({ tone: 'info', message: `Sacaste la foto de “${info.title}”.` });
                    onClose();
                  },
                });
              }}
            >
              Sacar de la web
            </Button>
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
          </div>
        </>
      )}
    </Dialog>
  );
}
