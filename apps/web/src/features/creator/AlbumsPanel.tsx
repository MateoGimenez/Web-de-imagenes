import { type CreatorAlbum, createAlbumInputSchema } from '@app/shared';
import { Eye, EyeOff, ExternalLink, Images, Tag, Trash2 } from 'lucide-react';
import { type SubmitEvent, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { TextArea, TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { EmptyState, ErrorState, Loading } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { errorMessage } from '../../lib/api-client';
import { type FieldErrors, focusFirstInvalid, parseValues } from '../../lib/forms';
import { parsePriceInput, usePriceFormatter } from '../../lib/money';
import { formatEventDate } from '../albums/format';
import { useCreateAlbum, useDeleteAlbum, useMyAlbums, useUpdateAlbum } from '../albums/use-albums';
import { centsToPriceInput } from './price-input';

/** Eventos del fotógrafo: crearlos con su precio por foto, mostrarlos u ocultarlos y borrarlos. */
export function AlbumsPanel() {
  const albums = useMyAlbums();
  return (
    <div className="space-y-10">
      <section aria-labelledby="nuevo-evento" className="space-y-4">
        <h2 id="nuevo-evento" className="text-[1.6rem] display">
          Nuevo evento
        </h2>
        <CreateAlbumForm />
      </section>
      <section aria-labelledby="mis-eventos" className="space-y-4">
        <h2 id="mis-eventos" className="text-[1.6rem] display">
          Mis eventos
        </h2>
        {albums.isPending ? (
          <Loading label="Cargando eventos…" />
        ) : albums.isError ? (
          <ErrorState message={errorMessage(albums.error)} onRetry={() => void albums.refetch()} />
        ) : albums.data.items.length === 0 ? (
          <EmptyState title="Todavía no creaste eventos">
            Creá uno por cada partido o fecha; después, al subir fotos, elegís a qué evento van.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-rule border-y border-line">
            {albums.data.items.map((album) => (
              <AlbumRow key={album.id} album={album} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function CreateAlbumForm() {
  const create = useCreateAlbum();
  const toast = useToast();
  const [errors, setErrors] = useState<FieldErrors>({});

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    // Los vacíos no se mandan (la fecha, la descripción y el precio son opcionales).
    const { price, ...values } = Object.fromEntries(
      [...new FormData(formEl)].filter(([, value]) => value !== ''),
    );
    const priceCents = typeof price === 'string' ? parsePriceInput(price) : undefined;
    const parsed = parseValues(createAlbumInputSchema, {
      ...values,
      ...(priceCents !== undefined && priceCents !== null && { priceCents }),
    });
    const nextErrors: FieldErrors = parsed.ok ? {} : { ...parsed.errors };
    if (priceCents === null) nextErrors.price = 'Escribí el precio en pesos, p. ej. 2000';
    else if (!parsed.ok && parsed.errors.priceCents) nextErrors.price = parsed.errors.priceCents;
    setErrors(nextErrors);
    if (!parsed.ok || priceCents === null) {
      create.reset();
      focusFirstInvalid(formEl);
      return;
    }
    create.mutate(parsed.data, {
      onSuccess: ({ album }) => {
        formEl.reset();
        toast({
          message:
            album.priceCents === null
              ? `Evento “${album.title}” creado. Sin precio: las fotos de pago necesitan uno propio.`
              : `Evento “${album.title}” creado. Ya podés subirle fotos.`,
        });
      },
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="grid gap-5 border border-line bg-paper-raised p-4 sm:p-6 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
    >
      <TextField
        name="title"
        label="Nombre del evento"
        placeholder="Final Sub-15 · Club Atlético"
        maxLength={120}
        error={errors.title}
      />
      <TextField name="eventDate" type="date" label="Fecha (opcional)" error={errors.eventDate} />
      <TextField
        name="price"
        label="Precio por foto (en pesos)"
        placeholder="2000"
        inputMode="decimal"
        autoComplete="off"
        hint="Lo pagan todas las fotos de pago del evento. Después podés ponerle otro precio a una foto puntual."
        className="max-w-48"
        error={errors.price}
      />
      <div className="md:col-span-2">
        <TextArea
          name="description"
          label="Descripción (opcional)"
          maxLength={2000}
          error={errors.description}
        />
      </div>
      {create.isError && (
        <div className="md:col-span-2">
          <Notice tone="error">{errorMessage(create.error)}</Notice>
        </div>
      )}
      <div className="md:col-span-2">
        <Button type="submit" pending={create.isPending} pendingLabel="Creando…">
          Crear evento
        </Button>
      </div>
    </form>
  );
}

function AlbumRow({ album }: { album: CreatorAlbum }) {
  const update = useUpdateAlbum();
  const remove = useDeleteAlbum();
  const price = usePriceFormatter();
  const [pricing, setPricing] = useState(false);
  // Borrar pide un segundo clic (en 4 s): las fotos no se borran, pero el enlace del evento sí.
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => {
      setConfirming(false);
    }, 4000);
    return () => {
      clearTimeout(timer);
    };
  }, [confirming]);

  const error = update.error ?? remove.error;
  return (
    <li className="flex flex-wrap items-center gap-4 py-3 sm:py-4">
      <span className="grid h-16 w-20 shrink-0 place-items-center overflow-hidden border border-line bg-paper-raised p-1 text-ink-muted shadow-[0_2px_6px_-3px_oklch(0_0_0/0.25)]">
        {album.coverUrl ? (
          <img src={album.coverUrl} alt="" className="size-full object-cover" />
        ) : (
          <Images aria-hidden className="size-6" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{album.title}</span>
        <span className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-ink-soft">
          {album.eventDate && <span>{formatEventDate(album.eventDate)}</span>}
          <span className="tabular-nums">
            {album.imageCount} {album.imageCount === 1 ? 'foto' : 'fotos'}
          </span>
          {album.priceCents === null ? (
            <span className="font-semibold text-ink">Sin precio por foto</span>
          ) : (
            <span className="font-semibold text-ink tabular-nums">
              {price(album.priceCents)} por foto
            </span>
          )}
          {!album.isVisible && (
            <span className="inline-flex h-5 items-center border border-line bg-paper-raised px-1.5 text-xs font-semibold text-ink">
              Oculto: no aparece en la web
            </span>
          )}
        </span>
        {error && (
          <span role="alert" className="mt-1 block text-sm font-semibold text-danger">
            {errorMessage(error)}
          </span>
        )}
      </span>
      <span className="flex flex-wrap gap-1">
        <Link
          to={`/eventos/${album.slug}`}
          className="grid size-10 place-items-center text-ink-soft hover:bg-paper-sunken hover:text-ink"
        >
          <ExternalLink aria-hidden className="size-5" />
          <span className="sr-only">Ver “{album.title}”</span>
        </Link>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setPricing(true);
          }}
          icon={<Tag aria-hidden className="size-4" />}
        >
          Precio
        </Button>
        <Button
          variant="ghost"
          size="sm"
          pending={update.isPending}
          onClick={() => {
            update.mutate({ id: album.id, input: { isVisible: !album.isVisible } });
          }}
          icon={
            album.isVisible ? (
              <EyeOff aria-hidden className="size-4" />
            ) : (
              <Eye aria-hidden className="size-4" />
            )
          }
        >
          {album.isVisible ? 'Ocultar' : 'Mostrar'}
        </Button>
        <Button
          variant={confirming ? 'danger' : 'ghost'}
          size="sm"
          pending={remove.isPending}
          onClick={() => {
            if (confirming) remove.mutate(album.id);
            else setConfirming(true);
          }}
          icon={<Trash2 aria-hidden className="size-4" />}
        >
          {confirming ? '¿Seguro? Borrar' : 'Borrar'}
        </Button>
      </span>
      <Dialog
        open={pricing}
        onClose={() => {
          setPricing(false);
        }}
        title="Precio por foto"
        size="sm"
      >
        {pricing && (
          <AlbumPriceForm
            album={album}
            onClose={() => {
              setPricing(false);
            }}
          />
        )}
      </Dialog>
    </li>
  );
}

/**
 * Cambiar el precio del evento. Afecta a las fotos de pago que usan el precio del evento (las que
 * tienen precio propio no cambian) y solo para las próximas ventas.
 */
function AlbumPriceForm({ album, onClose }: { album: CreatorAlbum; onClose: () => void }) {
  const update = useUpdateAlbum();
  const toast = useToast();
  const price = usePriceFormatter();
  const [text, setText] = useState(
    album.priceCents === null ? '' : centsToPriceInput(album.priceCents),
  );
  const [error, setError] = useState<string>();

  function save(priceCents: number | null) {
    update.mutate(
      { id: album.id, input: { priceCents } },
      {
        onSuccess: () => {
          toast({
            message:
              priceCents === null
                ? `“${album.title}” quedó sin precio por foto.`
                : `Las fotos de “${album.title}” ahora salen ${price(priceCents)}.`,
          });
          onClose();
        },
      },
    );
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const cents = parsePriceInput(text);
    if (cents === null) {
      setError('Escribí el precio en pesos, p. ej. 2000 o 2.500');
      focusFirstInvalid(event.currentTarget);
      return;
    }
    setError(undefined);
    if (cents === album.priceCents) {
      onClose();
      return;
    }
    save(cents);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <p>
        <span className="font-semibold">{album.title}</span>
        <br />
        <span className="text-ink-soft">
          Vale para las fotos de pago del evento que no tienen precio propio. Lo que ya se vendió no
          cambia. Sin precio por foto, esas fotos no se pueden comprar hasta que les pongas uno.
        </span>
      </p>
      <TextField
        name="price"
        label="Precio por foto (en pesos)"
        placeholder="2000"
        inputMode="decimal"
        autoComplete="off"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
        className="max-w-48"
        error={error}
      />
      {update.isError && <Notice tone="error">{errorMessage(update.error)}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" pending={update.isPending} pendingLabel="Guardando…">
          Guardar precio
        </Button>
        {album.priceCents !== null && (
          <Button
            variant="ghost"
            disabled={update.isPending}
            onClick={() => {
              save(null);
            }}
          >
            Quitar el precio
          </Button>
        )}
      </div>
    </form>
  );
}
