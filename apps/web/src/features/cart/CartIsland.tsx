import { ChevronUp, Images, X } from 'lucide-react';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Notice } from '../../components/ui/Notice';
import { Loading } from '../../components/ui/States';
import { PriceTicket } from '../../components/ui/Ticket';
import { useToast } from '../../components/ui/toast-context';
import { ApiError, errorMessage } from '../../lib/api-client';
import { DURATION, EASE_OUT } from '../../lib/motion';
import { useMe } from '../auth/use-auth';
import { formatPhotoNumber } from '../images/numbering';
import { BuyCoins } from '../unlock/UnlockDialog';
import { planUnlock } from '../unlock/unlock-plan';
import { formatCoins } from '../wallet/format';
import { useUnlockBatch, useWallet } from '../wallet/use-wallet';
import { cart, type CartItem, cartTotal, useCart } from './cart-store';

const SPRING = { type: 'spring', stiffness: 420, damping: 38, mass: 0.9 } as const;
const photos = (n: number) => `${String(n)} ${n === 1 ? 'foto' : 'fotos'}`;

/**
 * El carrito flotante. Cerrado es una "isla" grafito abajo al centro con las miniaturas, la
 * cantidad y el total; al tocarla se expande (la misma pieza cambia de forma) en el panel con la
 * lista, el total y el pago con coins. No aparece vacío ni con el visor de fotos abierto.
 */
export function CartIsland() {
  const items = useCart();
  const { search } = useLocation();
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  const islandButton = useRef<HTMLButtonElement>(null);
  const viewerOpen = new URLSearchParams(search).has('foto');
  const visible = items.length > 0 && !viewerOpen;
  const expanded = open && visible;

  function close() {
    setOpen(false);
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
              initial={reduced ? false : { y: 90, opacity: 0, scale: 0.92 }}
              animate={{
                y: 0,
                opacity: 1,
                scale: 1,
                backgroundColor: expanded ? 'var(--color-paper-raised)' : 'var(--color-night)',
              }}
              exit={{ y: 90, opacity: 0, scale: 0.92 }}
              transition={{ ...SPRING, backgroundColor: { duration: DURATION.base } }}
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
                    setOpen(true);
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

/** La isla cerrada: miniaturas apiladas, cantidad, total y "Ver carrito". */
function IslandSummary({
  items,
  onOpen,
  ref,
}: {
  items: readonly CartItem[];
  onOpen: () => void;
  ref: React.Ref<HTMLButtonElement>;
}) {
  const total = cartTotal(items);
  return (
    <m.button
      ref={ref}
      layout="position"
      type="button"
      aria-expanded={false}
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
          className="block text-sm font-semibold whitespace-nowrap"
        >
          {photos(items.length)}
        </m.span>
        <span className="block text-lg leading-tight font-semibold whitespace-nowrap tabular-nums">
          {formatCoins(total)}
        </span>
      </span>
      <span className="ml-auto flex items-center gap-1.5 border-l border-paper/20 pl-4 text-sm font-semibold whitespace-nowrap sm:pl-5">
        <span className="max-sm:sr-only">Ver carrito</span>
        <ChevronUp aria-hidden className="size-5" />
      </span>
    </m.button>
  );
}

/** El panel expandido: lista, total y pago con coins. */
function CartPanel({ items, onClose }: { items: readonly CartItem[]; onClose: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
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
            Vistas con marca de agua · el original en calidad completa queda en “Mis fotos”.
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
                <PriceTicket coins={item.priceCoins} size="sm" />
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

      <CartCheckout items={items} onDone={onClose} />
    </m.div>
  );
}

/** Pie del panel: total y la acción que corresponda (ingresar, confirmar email, pagar o cargar). */
function CartCheckout({ items, onDone }: { items: readonly CartItem[]; onDone: () => void }) {
  const location = useLocation();
  const returnPath = `${location.pathname}${location.search}`;
  const me = useMe();
  const user = me.data?.user;
  const total = cartTotal(items);

  return (
    <footer className="border-t border-rule bg-paper px-5 py-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <p className="text-sm text-ink-soft">Total a pagar</p>
          <p className="text-3xl numeral">{formatCoins(total)}</p>
        </div>
        {!user && !me.isPending && (
          <div className="flex flex-wrap gap-3">
            <ButtonLink to={`/ingresar?next=${encodeURIComponent(returnPath)}`}>
              Ingresar para pagar
            </ButtonLink>
            <ButtonLink to={`/registro?next=${encodeURIComponent(returnPath)}`} variant="outline">
              Crear cuenta
            </ButtonLink>
          </div>
        )}
      </div>
      {user && !user.emailVerified && (
        <p className="mt-3 text-sm text-ink-soft">
          Confirmá tu email para pagar: te mandamos un enlace cuando creaste la cuenta.
        </p>
      )}
      {user?.emailVerified && (
        <PayWithCoins items={items} total={total} returnPath={returnPath} onDone={onDone} />
      )}
    </footer>
  );
}

function PayWithCoins({
  items,
  total,
  returnPath,
  onDone,
}: {
  items: readonly CartItem[];
  total: number;
  returnPath: string;
  onDone: () => void;
}) {
  const wallet = useWallet();
  const pay = useUnlockBatch();
  const toast = useToast();

  if (wallet.isPending) return <Loading label="Consultando tu saldo…" />;
  if (wallet.isError) return <Notice tone="error">{errorMessage(wallet.error)}</Notice>;

  const balance = wallet.data.wallet.balanceCoins;
  const plan = planUnlock(total, balance);
  const serverSaysMissing =
    pay.error instanceof ApiError && pay.error.code === 'INSUFFICIENT_COINS';

  if (!plan.canAfford || serverSaysMissing) {
    return (
      <div className="mt-4 space-y-3">
        <p className="text-sm">
          Tenés <span className="font-semibold tabular-nums">{formatCoins(balance)}</span>: te
          faltan{' '}
          <span className="font-semibold text-danger tabular-nums">
            {formatCoins(Math.max(plan.missing, 1))}
          </span>
          . Tu selección te espera acá mientras cargás.
        </p>
        <BuyCoins
          missing={Math.max(plan.missing, 1)}
          returnPath={returnPath}
          heading="Cargá coins y volvé a tu carrito"
          shortLabel="no te alcanza para el carrito"
        />
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-3">
      {pay.isError && <Notice tone="error">{errorMessage(pay.error)}</Notice>}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          size="lg"
          className="flex-1 sm:flex-none"
          icon={<Images aria-hidden className="size-5" />}
          pending={pay.isPending}
          pendingLabel="Desbloqueando…"
          onClick={() => {
            pay.mutate(
              items.map((item) => item.id),
              {
                onSuccess: (result) => {
                  cart.remove([...result.unlocked, ...result.alreadyUnlocked, ...result.skipped]);
                  onDone();
                  const n = result.unlocked.length;
                  toast({
                    message:
                      n > 0
                        ? `¡Listo! ${photos(n)} ${n === 1 ? 'nueva' : 'nuevas'} en “Mis fotos”. Te quedan ${formatCoins(result.balanceCoins)}.`
                        : 'Ya tenías estas fotos: no se te cobró nada.',
                  });
                },
              },
            );
          }}
        >
          Desbloquear {photos(items.length)} · {formatCoins(total)}
        </Button>
        <Button variant="ghost" size="lg" onClick={onDone}>
          Seguir viendo
        </Button>
      </div>
      <p className="text-sm text-ink-soft">
        Tenés {formatCoins(balance)}; después te quedan {formatCoins(plan.remaining)}. Se cobra una
        sola vez y solo las que todavía no son tuyas.
      </p>
    </div>
  );
}

/** Si la miniatura guardada venció (URL firmada), se oculta en vez de mostrar una imagen rota. */
function hideBroken(event: React.SyntheticEvent<HTMLImageElement>) {
  event.currentTarget.style.visibility = 'hidden';
}
