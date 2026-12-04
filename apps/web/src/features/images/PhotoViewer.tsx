import type { PublicImage } from '@app/shared';
import { ChevronLeft, ChevronRight, ExternalLink, Flag, X } from 'lucide-react';
import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { AccessMark, PriceTicket, Stamp } from '../../components/ui/Ticket';
import { errorMessage } from '../../lib/api-client';
import { useMe } from '../auth/use-auth';
import { formatCoins } from '../wallet/format';
import { formatPhotoNumber } from './numbering';
import { canOpenOriginal } from './price';
import { ReportDialog } from './ReportDialog';
import { useOpenOriginal, useOriginalUrl } from './use-images';
import { CartTextToggle } from '../cart/CartToggle';
import { shouldPrefetchMore, stepIndex, swipeDirection } from './viewer-nav';

export interface ViewerItem {
  image: PublicImage;
  number: number | null;
}

interface PhotoViewerProps {
  items: ViewerItem[];
  /** Índice abierto, o null si el visor está cerrado. */
  index: number | null;
  total?: number | undefined;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  /** Se llama al tocar "Desbloquear" en una foto bloqueada. */
  onUnlock?: (item: ViewerItem) => void;
  hasMore?: boolean;
  onLoadMore?: () => void;
  /** Foto recién desbloqueada: se anima el corte de la entrada y el sello. */
  celebrateId?: string | null;
  /** Muestra un enlace al perfil del creador (en "Mis fotos"). */
  showCreator?: boolean;
}

/** Visor a pantalla completa con navegación por teclado, botones y deslizamiento. */
export function PhotoViewer({
  items,
  index,
  total,
  onIndexChange,
  onClose,
  onUnlock,
  hasMore = false,
  onLoadMore,
  celebrateId = null,
  showCreator = false,
}: PhotoViewerProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = index !== null && items.length > 0;
  const current = open ? items[Math.min(index, items.length - 1)] : undefined;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Cerca del final se piden más fotos, así se puede seguir avanzando.
  useEffect(() => {
    if (index !== null && shouldPrefetchMore(index, items.length, hasMore)) onLoadMore?.();
  }, [index, items.length, hasMore, onLoadMore]);

  function go(delta: -1 | 1) {
    if (index === null) return;
    const next = stepIndex(index, delta, items.length);
    if (next !== index) onIndexChange(next);
  }

  const start = useRef<{ x: number; y: number } | null>(null);
  function onPointerDown(event: PointerEvent) {
    start.current = { x: event.clientX, y: event.clientY };
  }
  function onPointerUp(event: PointerEvent) {
    if (!start.current) return;
    const direction = swipeDirection(
      event.clientX - start.current.x,
      event.clientY - start.current.y,
    );
    start.current = null;
    if (direction !== 0) go(direction);
  }

  const position = index ?? 0;
  const canPrev = position > 0;
  const canNext = position < items.length - 1;

  return (
    <dialog
      ref={ref}
      aria-label="Visor de fotos"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') go(1);
        if (event.key === 'ArrowLeft') go(-1);
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-night p-0 text-paper backdrop:bg-night"
    >
      {current && (
        <div className="flex h-full flex-col">
          <header className="flex items-center gap-4 border-b border-night-soft px-4 py-2 sm:px-6">
            {current.number !== null && (
              <p className="shrink-0 text-2xl numeral sm:text-3xl">
                <span className="mr-1 align-top text-sm text-club-ink">Nº</span>
                {formatPhotoNumber(current.number)}
                {total !== undefined && (
                  <>
                    {' '}
                    <span className="ml-1 text-sm font-medium text-club-ink">de {total}</span>
                  </>
                )}
              </p>
            )}
            <div className="min-w-0 flex-1">
              <h2 className="line-clamp-2 font-semibold [overflow-wrap:anywhere]">
                {current.image.title}
              </h2>
              {showCreator && (
                <Link
                  to={`/c/${current.image.creatorHandle}`}
                  className="text-sm text-club-ink hover:underline"
                >
                  @{current.image.creatorHandle}
                </Link>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="grid size-11 shrink-0 place-items-center hover:bg-night-soft"
            >
              <X aria-hidden className="size-6" />
              <span className="sr-only">Cerrar visor</span>
            </button>
          </header>

          <div
            className="relative min-h-0 flex-1 touch-pan-y select-none"
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
          >
            <Stage key={current.image.id} image={current.image} />
            <NavButton
              side="left"
              disabled={!canPrev}
              onClick={() => {
                go(-1);
              }}
            />
            <NavButton
              side="right"
              disabled={!canNext}
              onClick={() => {
                go(1);
              }}
            />
          </div>

          <ViewerFooter
            item={current}
            celebrate={celebrateId === current.image.id}
            onUnlock={onUnlock}
          />
        </div>
      )}
    </dialog>
  );
}

function NavButton({
  side,
  disabled,
  onClick,
}: {
  side: 'left' | 'right';
  disabled: boolean;
  onClick: () => void;
}) {
  const Icon = side === 'left' ? ChevronLeft : ChevronRight;
  return (
    // En la primera o la última foto queda atenuado con aria-disabled (no `disabled`): si se
    // deshabilitara, el foco del teclado caería al body.
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      aria-disabled={disabled || undefined}
      className={`absolute top-1/2 ${side === 'left' ? 'left-2 sm:left-4' : 'right-2 sm:right-4'} grid size-12 -translate-y-1/2 place-items-center bg-night/70 text-paper transition-opacity hover:bg-paper hover:text-night aria-disabled:cursor-default aria-disabled:opacity-25 aria-disabled:hover:bg-night/70 aria-disabled:hover:text-paper`}
    >
      <Icon aria-hidden className="size-7" />
      <span className="sr-only">{side === 'left' ? 'Foto anterior' : 'Foto siguiente'}</span>
    </button>
  );
}

/**
 * La foto grande. Si quien mira puede ver el original, se pide su URL firmada y se
 * superpone a la vista previa cuando termina de cargar. Si no, queda la vista previa protegida.
 */
function Stage({ image }: { image: PublicImage }) {
  const canSeeOriginal = canOpenOriginal(image);
  const original = useOriginalUrl(canSeeOriginal ? image.id : null);
  const [originalLoaded, setOriginalLoaded] = useState(false);
  const loadingOriginal = canSeeOriginal && !originalLoaded && !original.isError;

  return (
    <div className="absolute inset-0">
      <img
        src={image.previewUrl}
        alt={image.description ?? image.title}
        className="absolute inset-0 size-full object-contain p-2 sm:p-6"
        draggable={false}
      />
      {original.data && (
        <img
          src={original.data.url}
          alt=""
          aria-hidden
          onLoad={() => {
            setOriginalLoaded(true);
          }}
          className={`absolute inset-0 size-full object-contain p-2 transition-opacity duration-300 sm:p-6 ${originalLoaded ? 'opacity-100' : 'opacity-0'}`}
          draggable={false}
        />
      )}
      {loadingOriginal && (
        <p
          role="status"
          className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 bg-night/80 px-3 py-1.5 text-sm"
        >
          <Spinner /> Cargando original…
        </p>
      )}
    </div>
  );
}

function ViewerFooter({
  item,
  celebrate,
  onUnlock,
}: {
  item: ViewerItem;
  celebrate: boolean;
  onUnlock: ((item: ViewerItem) => void) | undefined;
}) {
  const { image } = item;
  const openOriginal = useOpenOriginal();
  const locked = image.access === 'locked';
  const me = useMe().data?.user;
  // Se puede denunciar con sesión iniciada y si la foto no es propia.
  const canReport = me !== undefined && me !== null && me.creatorHandle !== image.creatorHandle;
  const [reporting, setReporting] = useState(false);

  return (
    // La cartela de la sala oscura: papel blanco con el estado, el texto y la acción.
    <footer className="border-t border-line bg-paper-raised px-4 py-3 text-ink sm:px-6">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="relative flex min-h-12 items-center">
          {celebrate && image.access === 'unlocked' ? (
            <>
              <span className="absolute left-0">
                <PriceTicket coins={image.priceCoins ?? 0} size="lg" tearing />
              </span>
              <Stamp size="lg" tone="club" animate>
                Tuya
              </Stamp>
            </>
          ) : (
            <AccessMark access={image.access} priceCoins={image.priceCoins} size="lg" />
          )}
        </div>
        <p className="min-w-0 flex-1 basis-60 text-sm text-ink-soft">
          {locked
            ? 'Estás viendo una vista previa con marca de agua. Desbloqueala para ver y guardar el original.'
            : (image.description ?? 'Estás viendo el original en calidad completa.')}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {canReport && (
            <button
              type="button"
              onClick={() => {
                setReporting(true);
              }}
              className="inline-flex h-11 items-center gap-2 px-3 text-sm font-semibold text-ink-soft hover:bg-paper-sunken hover:text-ink"
            >
              <Flag aria-hidden className="size-4" />
              Denunciar
            </button>
          )}
          {locked && onUnlock && image.priceCoins !== null && (
            <CartTextToggle image={image} number={item.number} />
          )}
          {locked && onUnlock ? (
            <Button
              size="lg"
              onClick={() => {
                onUnlock(item);
              }}
            >
              Desbloquear por {formatCoins(image.priceCoins ?? 0)}
            </Button>
          ) : (
            !locked && (
              <Button
                pending={openOriginal.isPending}
                icon={<ExternalLink aria-hidden className="size-4" />}
                onClick={() => {
                  openOriginal.open(image.id);
                }}
              >
                Abrir original
              </Button>
            )
          )}
        </div>
      </div>
      {openOriginal.error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-danger">
          {errorMessage(openOriginal.error)}
        </p>
      )}
      <ReportDialog
        image={reporting ? image : null}
        onClose={() => {
          setReporting(false);
        }}
      />
    </footer>
  );
}
