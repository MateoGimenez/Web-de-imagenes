import { type KeyboardEvent, useEffect, useId } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { ButtonLink } from '../components/ui/Button';
import { Container, PageBand } from '../components/ui/Layout';
import { AccountDetails, ResendVerification } from '../features/account/AccountDetails';
import { OrdersHistory } from '../features/account/OrdersHistory';
import { PurchasedPhotos } from '../features/account/PurchasedPhotos';
import { recentPendingOrder, useMyOrders } from '../features/account/use-my-orders';
import { useMe } from '../features/auth/use-auth';
import { useMyUnlocks } from '../features/images/use-images';
import { formatPrice } from '../lib/money';

const TABS = [
  { id: 'fotos', label: 'Mis fotos' },
  { id: 'compras', label: 'Compras' },
  { id: 'datos', label: 'Datos' },
] as const;
type TabId = (typeof TABS)[number]['id'];

/** Enlaces viejos con ancla (#fotografo, #clave, #sesiones) que viven en "Datos". */
const DATA_ANCHORS = new Set(['fotografo', 'clave', 'sesiones']);

const count = new Intl.NumberFormat('es-AR');

/**
 * "Mi cuenta": el lugar del comprador. Arriba, lo urgente (confirmar el email, un pago a medias);
 * abajo, tres secciones: sus fotos para descargar, el historial de compras y sus datos.
 */
export function AccountPage() {
  const { data } = useMe();
  const user = data?.user;
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const anchor = location.hash.slice(1);
  const tab: TabId =
    TABS.find((t) => t.id === searchParams.get('seccion'))?.id ??
    (DATA_ANCHORS.has(anchor) ? 'datos' : 'fotos');
  const baseId = useId();

  const unlocks = useMyUnlocks();
  const orders = useMyOrders();
  const pending = recentPendingOrder(orders.data?.pages[0]?.items ?? []);

  useEffect(() => {
    if (anchor) document.getElementById(anchor)?.scrollIntoView();
  }, [anchor, tab]);

  if (!user) return null; // RequireAuth ya garantiza la sesión.

  function select(id: TabId) {
    setSearchParams(id === 'fotos' ? {} : { seccion: id }, { replace: true });
  }

  function onTabKey(event: KeyboardEvent) {
    const index = TABS.findIndex((t) => t.id === tab);
    let next: TabId | undefined;
    if (event.key === 'ArrowRight') next = TABS[(index + 1) % TABS.length]?.id;
    else if (event.key === 'ArrowLeft') next = TABS[(index - 1 + TABS.length) % TABS.length]?.id;
    else if (event.key === 'Home') next = TABS[0].id;
    else if (event.key === 'End') next = TABS[TABS.length - 1]?.id;
    if (!next) return;
    event.preventDefault();
    select(next);
    document.getElementById(`${baseId}-${next}-tab`)?.focus();
  }

  // Cantidades en las pestañas: con "+" si hay más páginas sin cargar todavía.
  const photoCount = countLabel(
    unlocks.data?.pages.reduce((sum, page) => sum + page.items.length, 0),
    unlocks.hasNextPage,
  );
  const orderCount = countLabel(
    orders.data?.pages.reduce((sum, page) => sum + page.items.length, 0),
    orders.hasNextPage,
  );
  const counts: Record<TabId, string | null> = {
    fotos: photoCount,
    compras: orderCount,
    datos: null,
  };

  return (
    <>
      <title>Mi cuenta</title>
      <PageBand
        title="Mi cuenta"
        meta={<span className="font-semibold text-ink">{user.email}</span>}
        actions={
          user.creatorHandle ? (
            <ButtonLink to="/creador" variant="outline">
              Panel de fotógrafo
            </ButtonLink>
          ) : undefined
        }
      />

      <Container className="mt-8 space-y-4">
        {!user.emailVerified && (
          <div className="border-y border-line bg-paper-raised px-4 py-4 sm:px-5">
            <ResendVerification compact />
          </div>
        )}
        {pending && (
          <div
            role="status"
            className="flex flex-col gap-3 border-y border-ink/60 bg-paper-raised px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
          >
            <div className="space-y-1">
              <p className="font-semibold">Tenés un pago sin terminar</p>
              <p className="text-sm text-ink-soft">
                {pending.items.length === 1
                  ? '1 foto'
                  : `${count.format(pending.items.length)} fotos`}{' '}
                por {formatPrice(pending.totalCents, pending.currency)}. Si ya pagaste, puede tardar
                unos minutos en acreditarse.
              </p>
            </div>
            <ButtonLink
              to={`/pagos/resultado/${pending.id}`}
              variant="ink"
              size="sm"
              className="self-start sm:self-auto"
            >
              Ver el estado del pago
            </ButtonLink>
          </div>
        )}
      </Container>

      <Container className="mt-8">
        {/* Pestañas: subrayado grafito en la activa. En celular, si no entran, se deslizan. */}
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div
            role="tablist"
            aria-label="Secciones de tu cuenta"
            className="flex min-w-max gap-7 border-b border-line"
          >
            {TABS.map((t) => (
              <button
                key={t.id}
                id={`${baseId}-${t.id}-tab`}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                aria-controls={`${baseId}-${t.id}-panel`}
                tabIndex={tab === t.id ? 0 : -1}
                onKeyDown={onTabKey}
                onClick={() => {
                  select(t.id);
                }}
                className="-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 border-transparent pt-2 pb-3 text-base font-semibold text-ink-soft transition-colors hover:text-ink aria-selected:border-ink aria-selected:text-ink"
              >
                {t.label}
                {counts[t.id] !== null && (
                  <span className="text-sm font-medium text-ink-muted tabular-nums">
                    {counts[t.id]}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
        <div
          role="tabpanel"
          id={`${baseId}-${tab}-panel`}
          aria-labelledby={`${baseId}-${tab}-tab`}
          tabIndex={0}
          className="mt-10 outline-offset-8"
        >
          {tab === 'fotos' && <PurchasedPhotos />}
          {tab === 'compras' && <OrdersHistory />}
          {tab === 'datos' && <AccountDetails user={user} />}
        </div>
      </Container>
    </>
  );
}

function countLabel(total: number | undefined, more: boolean): string | null {
  if (total === undefined || total === 0) return null;
  return `${count.format(total)}${more ? '+' : ''}`;
}
