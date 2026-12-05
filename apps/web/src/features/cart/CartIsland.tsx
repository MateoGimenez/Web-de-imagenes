import {
  type CartQuote,
  type CreateOrderResponse,
  type DiscountTier,
  quoteCart,
} from '@app/shared';
import { ChevronUp, Lock, Sparkles, X } from 'lucide-react';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Notice } from '../../components/ui/Notice';
import { PriceTicket } from '../../components/ui/Ticket';
import { useToast } from '../../components/ui/toast-context';
import { ApiError, errorMessage } from '../../lib/api-client';
import { usePriceFormatter } from '../../lib/money';
import { DURATION, EASE_OUT } from '../../lib/motion';
import { saveReturnTo } from '../../lib/return-to';
import { useMe, useResendVerification } from '../auth/use-auth';
import { formatPhotoNumber } from '../images/numbering';
import { useCreateOrder } from '../orders/use-orders';
import { useSite } from '../site/use-site';
import {
  cart,
  type CartItem,
  cartPanel,
  cartPrices,
  useCart,
  useCartPanelOpen,
} from './cart-store';

const SPRING = { type: 'spring', stiffness: 420, damping: 38, mass: 0.9 } as const;
const photos = (n: number) => `${String(n)} ${n === 1 ? 'foto' : 'fotos'}`;
const NO_TIERS: readonly DiscountTier[] = [];

/** Cotización del carrito con los descuentos por cantidad vigentes. */
function useCartQuote(items: readonly CartItem[]) {
  const tiers = useSite().data?.discountTiers ?? NO_TIERS;
  return { quote: quoteCart(cartPrices(items), tiers), tiers };
}

/**
 * El carrito flotante. Cerrado es una "isla" grafito abajo al centro con las miniaturas, la
 * cantidad y el total; al tocarla se expande (la misma pieza cambia de forma) en el panel con la
 * lista, los descuentos por cantidad y el pago con Mercado Pago. No aparece vacío, con el visor
 * de fotos abierto ni en las páginas del pago.
 */
export function CartIsland() {
  const items = useCart();
  const { pathname, search } = useLocation();
  const open = useCartPanelOpen();
  const reduced = useReducedMotion();
  const islandButton = useRef<HTMLButtonElement>(null);
  const viewerOpen = new URLSearchParams(search).has('foto');
  // En la pasarela y en el resultado del pago ya se está pagando esa selección: la isla taparía
  // el detalle del pedido y ofrecería pagar de nuevo.
  const paying = pathname.startsWith('/pagos/');
  const visible = items.length > 0 && !viewerOpen && !paying;
  const expanded = open && visible;

  // Si el carrito se vacía con el panel abierto, se cierra (y no reaparece abierto después).
  useEffect(() => {
    if (items.length === 0) cartPanel.set(false);
  }, [items.length]);

  function close() {
    cartPanel.set(false);
    requestAnimationFrame(() => islandButton.current?.focus());
  }

  useEffect(() => {
    if (!expanded) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [expanded]);

  return (
    <>
      <AnimatePresence>
        {expanded && (
          <m.div
            key="velo"
            aria-hidden
            className="fixed inset-0 z-50 bg-night/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DURATION.fast }}
            onClick={close}
          />
        )}
      </AnimatePresence>
      <div
        className={`pointer-events-none fixed inset-x-0 bottom-3 flex justify-center sm:bottom-6 ${
          expanded ? 'z-50 px-3 sm:px-6' : 'z-40 pr-[4.75rem] pl-3 sm:px-28'
        }`}
      >
        <AnimatePresence>
          {visible && (
            <m.section
              key="carrito"
              layout
              aria-label="Carrito"
              role={expanded ? 'dialog' : undefined}
              aria-modal={expanded || undefined}
              initial={reduced ? false : { y: 90, opacity: 0, scale: 0.92 }}
              animate={{
                y: 0,
                opacity: 1,
                scale: 1,
                backgroundColor: expanded ? 'var(--color-paper-raised)' : 'var(--color-night)',
              }}
              exit={reduced ? { opacity: 0 } : { y: 90, opacity: 0, scale: 0.92 }}
              transition={
                reduced
                  ? { duration: 0 }
                  : { ...SPRING, backgroundColor: { duration: DURATION.base } }
              }
              style={{ borderRadius: expanded ? 4 : 2 }}
              className={`pointer-events-auto overflow-hidden shadow-[0_24px_60px_-24px_oklch(0_0_0/0.65)] ${
                expanded ? 'w-[min(100%,44rem)] text-ink ring-1 ring-line' : 'w-auto text-paper'
              }`}
            >
              {expanded ? (
                <CartPanel items={items} onClose={close} />
              ) : (
                <IslandSummary
                  ref={islandButton}
                  items={items}
                  onOpen={() => {
                    cartPanel.set(true);
                  }}
                />
              )}
            </m.section>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}

/** La isla cerrada: miniaturas apiladas, cantidad, total (con el descuento) y "Ver carrito". */
function IslandSummary({
  items,
  onOpen,
  ref,
}: {
  items: readonly CartItem[];
  onOpen: () => void;
  ref: React.Ref<HTMLButtonElement>;
}) {
  const { quote } = useCartQuote(items);
  const price = usePriceFormatter();
  return (
    <m.button
      ref={ref}
      layout="position"
      type="button"
      aria-expanded={false}
      aria-haspopup="dialog"
      onClick={onOpen}
      className="flex h-16 items-center gap-4 pr-4 pl-3 text-left sm:gap-5 sm:pr-5"
    >
      <span className="flex shrink-0">
        {items.slice(-3).map((item, i) => (
          <m.img
            key={item.id}
            layoutId={`cart-thumb-${item.id}`}
            src={item.thumbUrl}
            alt=""
            className={`size-10 border-2 border-night bg-night-soft object-cover ${i > 0 ? '-ml-4' : ''}`}
            onError={hideBroken}
          />
        ))}
      </span>
      <span className="min-w-0">
        <m.span
          key={items.length}
          initial={{ y: -8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          className="flex items-center gap-2 text-sm font-semibold whitespace-nowrap"
        >
          {photos(items.length)}
          {quote.discountPercent > 0 && (
            <span className="bg-paper px-1.5 text-xs leading-5 font-bold text-night tabular-nums">
              −{quote.discountPercent}%
            </span>
          )}
        </m.span>
        <span className="block text-lg leading-tight font-semibold whitespace-nowrap tabular-nums">
          {price(quote.totalCents)}
        </span>
      </span>
      <span className="ml-auto flex items-center gap-1.5 border-l border-paper/20 pl-4 text-sm font-semibold whitespace-nowrap sm:pl-5">
        <span className="max-sm:sr-only">Ver carrito</span>
        <ChevronUp aria-hidden className="size-5" />
      </span>
    </m.button>
  );
}

/** El panel expandido: lista, beneficio por cantidad, total y pago. */
function CartPanel({ items, onClose }: { items: readonly CartItem[]; onClose: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { quote, tiers } = useCartQuote(items);
  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <m.div
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: DURATION.base, delay: 0.08 }}
      className="max-h-[min(88svh,46rem)] overflow-y-auto overscroll-contain"
    >
      <header className="sticky top-0 z-10 flex items-start gap-3 border-b border-rule bg-paper-raised px-5 pt-5 pb-4">
        <div className="min-w-0 flex-1">
          <h2 ref={heading} tabIndex={-1} className="text-xl display outline-none">
            Tu selección{' '}
            <span className="text-ink-muted tabular-nums">({String(items.length)})</span>
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Vistas con marca de agua · al pagar recibís los originales en calidad completa.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            cart.clear();
          }}
          className="h-10 px-3 text-sm font-semibold text-ink-soft hover:bg-paper-sunken hover:text-ink"
        >
          Vaciar
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar carrito"
          className="grid size-10 place-items-center text-ink-soft hover:bg-paper-sunken hover:text-ink"
        >
          <X aria-hidden className="size-5" />
        </button>
      </header>

      {tiers.length > 0 && <DiscountLadder quote={quote} tiers={tiers} />}

      <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 px-5 py-4 sm:grid-cols-2">
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <m.li
              key={item.id}
              layout
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: DURATION.fast }}
              className="flex min-w-0 items-center gap-3 border border-line bg-paper p-2"
            >
              <m.img
                layoutId={`cart-thumb-${item.id}`}
                src={item.thumbUrl}
                alt=""
                className="aspect-[3/2] w-20 shrink-0 border border-line bg-paper-sunken object-cover"
                onError={hideBroken}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {item.number !== null && (
                    <span className="text-ink-muted tabular-nums">
                      Nº {formatPhotoNumber(item.number)}{' '}
                    </span>
                  )}
                  {item.title}
                </p>
                <PriceTicket cents={item.priceCents} size="sm" />
              </div>
              <button
                type="button"
                onClick={() => {
                  cart.remove(item.id);
                }}
                aria-label={`Quitar ${item.title} del carrito`}
                className="grid size-10 shrink-0 place-items-center text-ink-soft hover:bg-paper-sunken hover:text-ink"
              >
                <X aria-hidden className="size-4" />
              </button>
            </m.li>
          ))}
        </AnimatePresence>
      </ul>

      <CartCheckout items={items} quote={quote} onDone={onClose} />
    </m.div>
  );
}

/** "Sumá 1 foto más y ahorrás 20 %." */
const nudge = (missing: number, percent: number) =>
  `Sumá ${missing === 1 ? '1 foto más' : `${String(missing)} fotos más`} y ahorrás ${String(percent)}%.`;

/**
 * Los descuentos por cantidad como escalera: el escalón alcanzado marcado y el empujón al
 * siguiente. El texto se anuncia al cambiar (al sumar o quitar fotos).
 */
function DiscountLadder({ quote, tiers }: { quote: CartQuote; tiers: readonly DiscountTier[] }) {
  const sorted = [...tiers].sort((a, b) => a.minPhotos - b.minPhotos);
  const applied = sorted.filter((tier) => quote.count >= tier.minPhotos).at(-1);
  const { nextTier } = quote;
  return (
    <div className="border-b border-rule bg-paper px-5 py-3.5">
      <p aria-live="polite" className="flex items-start gap-2 text-sm">
        <Sparkles aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>
          {applied && (
            <span className="font-semibold">
              Beneficio: {applied.percent}% menos por llevar {applied.minPhotos} o más.{' '}
            </span>
          )}
          {nextTier ? (
            <span className={applied ? 'text-ink-soft' : 'font-semibold'}>
              {nudge(nextTier.missing, nextTier.percent)}
            </span>
          ) : (
            <span className="text-ink-soft">Ya tenés el mayor descuento.</span>
          )}
        </span>
      </p>
      <ol aria-label="Descuentos por cantidad" className="mt-2.5 flex flex-wrap gap-2">
        {sorted.map((tier) => {
          const active = tier === applied;
          const reached = quote.count >= tier.minPhotos;
          return (
            <li
              key={tier.minPhotos}
              className={`inline-flex h-7 items-center border px-2.5 text-xs font-semibold tabular-nums ${
                active
                  ? 'border-ink bg-ink text-paper-raised'
                  : reached
                    ? 'border-ink text-ink'
                    : 'border-line text-ink-soft'
              }`}
            >
              {tier.minPhotos}+ fotos · −{tier.percent}%
              {active && <span className="sr-only"> (aplicado)</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Pie del panel: subtotal, descuento, total y la acción que corresponda. */
function CartCheckout({
  items,
  quote,
  onDone,
}: {
  items: readonly CartItem[];
  quote: CartQuote;
  onDone: () => void;
}) {
  const location = useLocation();
  const returnPath = `${location.pathname}${location.search}`;
  const me = useMe();
  const user = me.data?.user;
  const price = usePriceFormatter();
  const next = encodeURIComponent(returnPath);

  return (
    <footer className="border-t border-rule bg-paper px-5 py-4">
      <dl className="space-y-1 text-sm">
        {quote.discountCents > 0 && (
          <>
            <div className="flex justify-between gap-4 text-ink-soft">
              <dt>Subtotal ({photos(quote.count)})</dt>
              <dd className="tabular-nums">{price(quote.subtotalCents)}</dd>
            </div>
            <div className="flex justify-between gap-4 font-semibold">
              <dt>Descuento por cantidad ({quote.discountPercent}%)</dt>
              <dd className="tabular-nums">−{price(quote.discountCents)}</dd>
            </div>
          </>
        )}
        <div className="flex items-end justify-between gap-4 pt-1">
          <dt className="text-ink-soft">Total a pagar</dt>
          <dd className="text-3xl numeral">{price(quote.totalCents)}</dd>
        </div>
      </dl>

      {!user && !me.isPending && (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-ink-soft">
            Para pagar necesitás una cuenta: ahí quedan tus fotos para descargarlas cuando quieras.
            Tu selección te espera acá.
          </p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink to={`/ingresar?next=${next}`} size="lg" className="flex-1 sm:flex-none">
              Ingresar para pagar
            </ButtonLink>
            <ButtonLink
              to={`/registro?next=${next}`}
              variant="outline"
              size="lg"
              className="flex-1 sm:flex-none"
            >
              Crear cuenta
            </ButtonLink>
          </div>
        </div>
      )}
      {user && !user.emailVerified && <VerifyEmail />}
      {user?.emailVerified && (
        <PayWithMercadoPago items={items} quote={quote} returnPath={returnPath} onDone={onDone} />
      )}
    </footer>
  );
}

function VerifyEmail() {
  const resend = useResendVerification();
  return (
    <div className="mt-4 space-y-3">
      <p className="text-sm">
        Confirmá tu email para pagar: te mandamos un enlace cuando creaste la cuenta. Tu selección
        queda guardada acá.
      </p>
      {resend.isSuccess && <Notice tone="success">{resend.data.message}</Notice>}
      {resend.isError && <Notice tone="error">{errorMessage(resend.error)}</Notice>}
      <Button
        variant="outline"
        pending={resend.isPending}
        onClick={() => {
          resend.mutate();
        }}
      >
        Reenviar email
      </Button>
    </div>
  );
}

/** Aviso cuando el pedido que armó la API no coincide con el carrito. */
function reviewMessage(skippedCount: number, priceChanged: boolean): string {
  if (skippedCount === 0) {
    return priceChanged ? 'Algún precio cambió desde que armaste el carrito. ' : '';
  }
  const one = skippedCount === 1;
  return one
    ? '1 foto de tu selección ya era tuya o dejó de estar a la venta: no se cobra y la sacamos del carrito. '
    : `${String(skippedCount)} fotos de tu selección ya eran tuyas o dejaron de estar a la venta: no se cobran y las sacamos del carrito. `;
}

/**
 * Crea el pedido y manda a Mercado Pago. La API recalcula precios y descuento: si saltea fotos
 * (ya eran tuyas, se retiraron) o el total cambió, se avisa antes de ir a pagar. El carrito no
 * se vacía acá: se vacía en la página de resultado cuando el pago se acredita (si el usuario
 * abandona en Mercado Pago, su selección sigue intacta).
 */
function PayWithMercadoPago({
  items,
  quote,
  returnPath,
  onDone,
}: {
  items: readonly CartItem[];
  quote: CartQuote;
  returnPath: string;
  onDone: () => void;
}) {
  const create = useCreateOrder();
  const toast = useToast();
  const price = usePriceFormatter();
  const [redirecting, setRedirecting] = useState(false);
  // Pedido ya creado que necesita confirmación (cambió algo respecto del carrito).
  const [review, setReview] = useState<CreateOrderResponse | null>(null);

  function goToCheckout(url: string) {
    saveReturnTo(returnPath);
    setRedirecting(true);
    window.location.assign(url);
  }

  function pay() {
    create.mutate(
      items.map((item) => item.id),
      {
        onSuccess: (result) => {
          if (result.skipped.length > 0) cart.remove(result.skipped);
          if (result.skipped.length > 0 || result.order.totalCents !== quote.totalCents) {
            setReview(result);
            return;
          }
          goToCheckout(result.checkoutUrl);
        },
        onError: (error) => {
          if (error instanceof ApiError && error.code === 'NOTHING_TO_PAY') {
            cart.clear();
            onDone();
            toast({
              tone: 'info',
              message:
                'Ya tenías estas fotos o dejaron de estar a la venta: no hay nada para cobrar.',
            });
          }
        },
      },
    );
  }

  if (review) {
    const { order, skipped, checkoutUrl } = review;
    return (
      <div className="mt-4 space-y-3">
        <Notice tone="info">
          {reviewMessage(skipped.length, order.totalCents !== quote.totalCents)}
          El total a pagar es{' '}
          <span className="font-semibold tabular-nums">{price(order.totalCents)}</span>
          {order.discountCents > 0 && ` (con ${String(order.discountPercent)}% de descuento)`}.
        </Notice>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            size="lg"
            className="flex-1 sm:flex-none"
            pending={redirecting}
            pendingLabel="Yendo a Mercado Pago…"
            onClick={() => {
              goToCheckout(checkoutUrl);
            }}
          >
            Pagar con Mercado Pago · {price(order.totalCents)}
          </Button>
          <Button
            variant="ghost"
            size="lg"
            onClick={() => {
              setReview(null);
            }}
          >
            Revisar el carrito
          </Button>
        </div>
      </div>
    );
  }

  const nothingToPay = create.error instanceof ApiError && create.error.code === 'NOTHING_TO_PAY';
  return (
    <div className="mt-4 space-y-3">
      {create.isError && !nothingToPay && (
        <Notice tone="error">{errorMessage(create.error)}</Notice>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          size="lg"
          className="flex-1 sm:flex-none"
          pending={create.isPending || redirecting}
          pendingLabel={redirecting ? 'Yendo a Mercado Pago…' : 'Preparando el pago…'}
          onClick={pay}
        >
          Pagar con Mercado Pago · {price(quote.totalCents)}
        </Button>
        <Button variant="ghost" size="lg" onClick={onDone}>
          Seguir eligiendo
        </Button>
      </div>
      <p className="flex items-start gap-2 text-sm text-ink-soft">
        <Lock aria-hidden className="mt-0.5 size-4 shrink-0" />
        Pagás en Mercado Pago con tarjeta, débito o dinero en cuenta. Apenas se acredita, las fotos
        quedan en “Mis fotos” en calidad original.
      </p>
    </div>
  );
}

/** Si la miniatura guardada venció (URL firmada), se oculta en vez de mostrar una imagen rota. */
function hideBroken(event: React.SyntheticEvent<HTMLImageElement>) {
  event.currentTarget.style.visibility = 'hidden';
}
