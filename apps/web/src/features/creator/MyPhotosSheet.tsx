import type { CreatorImage, ImageStatus } from '@app/shared';
import { Eye, EyeOff, ExternalLink, Pencil, Trash2 } from 'lucide-react';
import { type SubmitEvent, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Segmented, SelectField, TextArea, TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { EmptyState, ErrorState, Loading } from '../../components/ui/States';
import { PriceTicket } from '../../components/ui/Ticket';
import { useToast } from '../../components/ui/toast-context';
import { errorMessage } from '../../lib/api-client';
import type { FieldErrors } from '../../lib/forms';
import { useDeleteImage, useMyImages, useOpenOriginal, useUpdateImage } from '../images/use-images';
import { buildImageUpdate } from './image-edit';
import { useMyAlbums } from '../albums/use-albums';

const STATUS: Record<ImageStatus, { label: string; className: string }> = {
  PUBLISHED: { label: 'Publicada', className: 'border-ok/45 text-ok' },
  HIDDEN: { label: 'Oculta', className: 'border-line text-ink-soft' },
  PROCESSING: { label: 'Procesando', className: 'border-ink text-ink' },
  REMOVED: { label: 'Retirada por moderación', className: 'border-danger/50 text-danger' },
};

const DESCRIPTION_MAX = 2000;

const fieldText = (value: FormDataEntryValue | null) => (typeof value === 'string' ? value : '');
const dateFormat = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium' });

/** Planilla de las fotos del creador con sus acciones. */
export function MyPhotosSheet() {
  const images = useMyImages();
  const [editing, setEditing] = useState<CreatorImage | null>(null);
  const [deleting, setDeleting] = useState<CreatorImage | null>(null);

  if (images.isPending) return <Loading label="Cargando tus fotos…" />;
  if (images.isError) {
    return (
      <ErrorState message={errorMessage(images.error)} onRetry={() => void images.refetch()} />
    );
  }
  const items = images.data.items;
  if (items.length === 0) {
    return (
      <EmptyState title="Todavía no subiste fotos">
        Arrastrá tu primera foto al recuadro de arriba. Podés publicarla gratis o ponerle precio.
      </EmptyState>
    );
  }

  const published = items.filter((i) => i.status === 'PUBLISHED').length;

  return (
    <section aria-labelledby="mis-fotos" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="mis-fotos" className="text-[1.35rem] display">
          Tus fotos
        </h2>
        <p className="text-sm text-ink-soft tabular-nums">
          {items.length} en total · {published} publicadas
        </p>
      </div>
      <ul className="border-t border-line">
        {items.map((image) => (
          <SheetRow
            key={image.id}
            image={image}
            onEdit={() => {
              setEditing(image);
            }}
            onDelete={() => {
              setDeleting(image);
            }}
          />
        ))}
      </ul>
      <EditImageDialog
        image={editing}
        onClose={() => {
          setEditing(null);
        }}
      />
      <DeleteImageDialog
        image={deleting}
        onClose={() => {
          setDeleting(null);
        }}
      />
    </section>
  );
}

function SheetRow({
  image,
  onEdit,
  onDelete,
}: {
  image: CreatorImage;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const update = useUpdateImage();
  const original = useOpenOriginal();
  const toast = useToast();
  const status = STATUS[image.status];
  const removed = image.status === 'REMOVED';
  const hidden = image.status === 'HIDDEN';
  const error = update.error ?? original.error;

  return (
    <li className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 gap-y-3 border-b border-rule py-4 sm:grid-cols-[8rem_minmax(0,1fr)_auto] sm:items-center">
      <img
        src={image.thumbUrl}
        alt=""
        loading="lazy"
        className={`aspect-[3/2] w-full object-cover ${hidden ? 'opacity-50 grayscale' : ''}`}
      />
      <div className="min-w-0 space-y-1.5">
        <p className="truncate font-semibold">{image.title}</p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-ink-soft">
          <span
            className={`inline-flex h-5 items-center border bg-paper-raised px-1.5 text-xs font-semibold ${status.className}`}
          >
            {status.label}
          </span>
          {image.isPaid ? (
            <PriceTicket coins={image.priceCoins ?? 0} size="sm" />
          ) : (
            <span className="font-semibold text-ink">Gratis</span>
          )}
          <span className="tabular-nums">
            {image.unlockCount} {image.unlockCount === 1 ? 'venta' : 'ventas'}
          </span>
          <span>{dateFormat.format(new Date(image.createdAt))}</span>
        </p>
      </div>
      <div className="col-span-2 grid grid-cols-4 gap-1 max-sm:gap-1.5 sm:col-span-1 sm:flex sm:justify-end [&>*]:justify-center max-sm:[&>*]:px-1 sm:[&>*]:justify-start">
        <Button
          variant="ghost"
          size="sm"
          disabled={removed}
          onClick={onEdit}
          icon={<Pencil aria-hidden className="size-4" />}
        >
          Editar
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={removed}
          pending={update.isPending}
          icon={
            hidden ? (
              <Eye aria-hidden className="size-4" />
            ) : (
              <EyeOff aria-hidden className="size-4" />
            )
          }
          onClick={() => {
            update.mutate(
              { id: image.id, input: { status: hidden ? 'PUBLISHED' : 'HIDDEN' } },
              {
                onSuccess: () => {
                  toast({
                    tone: 'info',
                    message: hidden
                      ? `“${image.title}” vuelve a estar publicada.`
                      : `“${image.title}” quedó oculta. Quien la compró la sigue viendo.`,
                  });
                },
              },
            );
          }}
        >
          {hidden ? 'Publicar' : 'Ocultar'}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          pending={original.isPending}
          icon={<ExternalLink aria-hidden className="size-4" />}
          onClick={() => {
            original.open(image.id);
          }}
        >
          Original
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="text-danger hover:bg-danger-soft"
          disabled={removed}
          icon={<Trash2 aria-hidden className="size-4" />}
          onClick={onDelete}
        >
          Borrar
        </Button>
      </div>
      {error && (
        <div className="col-span-full">
          <Notice tone="error">{errorMessage(error)}</Notice>
        </div>
      )}
    </li>
  );
}

const PRICING_OPTIONS = [
  { value: 'free', label: 'Gratis' },
  { value: 'paid', label: 'De pago' },
] as const;

function EditImageDialog({ image, onClose }: { image: CreatorImage | null; onClose: () => void }) {
  return (
    <Dialog open={image !== null} onClose={onClose} title="Editar foto" size="lg">
      {image && <EditForm key={image.id} image={image} onClose={onClose} />}
    </Dialog>
  );
}

function EditForm({ image, onClose }: { image: CreatorImage; onClose: () => void }) {
  const update = useUpdateImage();
  const toast = useToast();
  const [pricing, setPricing] = useState<'free' | 'paid'>(image.isPaid ? 'paid' : 'free');
  const [description, setDescription] = useState(image.description ?? '');
  const albums = useMyAlbums().data?.items ?? [];
  const [albumId, setAlbumId] = useState(image.albumId ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = buildImageUpdate(image, {
      title: fieldText(form.get('title')),
      description,
      isPaid: pricing === 'paid',
      price: fieldText(form.get('priceCoins')),
    });
    setErrors(result.ok ? {} : result.errors);
    if (!result.ok) return;
    // Cambio de evento: va junto con el resto de la edición.
    if (albumId !== (image.albumId ?? '')) result.input.albumId = albumId || null;
    if (Object.keys(result.input).length === 0) {
      onClose();
      return;
    }
    update.mutate(
      { id: image.id, input: result.input },
      {
        onSuccess: () => {
          toast({ message: 'Cambios guardados.' });
          onClose();
        },
      },
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="flex items-center gap-4">
        <img src={image.thumbUrl} alt="" className="aspect-[3/2] w-32 object-cover" />
        <p className="text-sm text-ink-soft">
          {image.unlockCount > 0
            ? `Ya tiene ${String(image.unlockCount)} ${image.unlockCount === 1 ? 'venta' : 'ventas'}. Cambiar el precio no afecta lo que ya se pagó.`
            : 'Todavía no tiene ventas.'}
        </p>
      </div>
      <TextField
        name="title"
        label="Título"
        defaultValue={image.title}
        maxLength={120}
        error={errors.title}
      />
      <SelectField
        name="albumId"
        label="Evento"
        value={albumId}
        options={[
          ...albums.map((a) => ({ value: a.id, label: a.title })),
          { value: '', label: 'Sin evento' },
        ]}
        onChange={setAlbumId}
      />
      <TextArea
        name="description"
        label="Descripción (opcional)"
        value={description}
        onChange={(event) => {
          setDescription(event.target.value);
        }}
        maxLength={DESCRIPTION_MAX}
        count={{ current: description.length, max: DESCRIPTION_MAX }}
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
          defaultValue={image.priceCoins ?? ''}
          inputMode="numeric"
          min={1}
          step={1}
          className="max-w-40"
          error={errors.priceCoins}
        />
      )}
      {pricing !== (image.isPaid ? 'paid' : 'free') && (
        <Notice tone="info">
          {pricing === 'paid'
            ? 'Al pasarla a pago, la vista previa pública se regenera con marca de agua.'
            : 'Al hacerla gratis, cualquiera va a poder ver y abrir el original.'}
        </Notice>
      )}
      {update.isError && <Notice tone="error">{errorMessage(update.error)}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" pending={update.isPending} pendingLabel="Guardando…">
          Guardar cambios
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function DeleteImageDialog({
  image,
  onClose,
}: {
  image: CreatorImage | null;
  onClose: () => void;
}) {
  const remove = useDeleteImage();
  const update = useUpdateImage();
  const toast = useToast();
  const hasBuyers = (image?.unlockCount ?? 0) > 0;

  return (
    <Dialog
      open={image !== null}
      onClose={() => {
        remove.reset();
        onClose();
      }}
      title={hasBuyers ? 'No se puede borrar' : '¿Borrar la foto?'}
      size="sm"
    >
      {image && (
        <>
          <div className="flex items-center gap-4">
            <img src={image.thumbUrl} alt="" className="aspect-[3/2] w-28 object-cover" />
            <p className="font-semibold">{image.title}</p>
          </div>
          {hasBuyers ? (
            <p>
              Esta foto ya se vendió: quienes la compraron no pueden perderla. Si no querés que se
              vea más en tu perfil, ocultala.
            </p>
          ) : (
            <p>Se borra la foto y su original. No se puede deshacer.</p>
          )}
          {(remove.error ?? update.error) && (
            <Notice tone="error">{errorMessage(remove.error ?? update.error)}</Notice>
          )}
          <div className="flex flex-wrap gap-3">
            {hasBuyers ? (
              image.status !== 'HIDDEN' && (
                <Button
                  pending={update.isPending}
                  onClick={() => {
                    update.mutate(
                      { id: image.id, input: { status: 'HIDDEN' } },
                      {
                        onSuccess: () => {
                          toast({ tone: 'info', message: `“${image.title}” quedó oculta.` });
                          onClose();
                        },
                      },
                    );
                  }}
                >
                  Ocultarla
                </Button>
              )
            ) : (
              <Button
                variant="danger"
                pending={remove.isPending}
                pendingLabel="Borrando…"
                onClick={() => {
                  remove.mutate(image.id, {
                    onSuccess: () => {
                      toast({ tone: 'info', message: `Borraste “${image.title}”.` });
                      onClose();
                    },
                  });
                }}
              >
                Borrar definitivamente
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              {hasBuyers ? 'Cerrar' : 'Cancelar'}
            </Button>
          </div>
        </>
      )}
    </Dialog>
  );
}
