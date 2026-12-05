import { ArrowUpRight, Moon, ShoppingBag, Sun } from 'lucide-react';
import { AnimatePresence, m, useMotionValueEvent, useScroll } from 'motion/react';
import { useState } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { ScrollProgress } from '../components/motion/ScrollProgress';
import { ButtonLink } from '../components/ui/Button';
import { Container } from '../components/ui/Layout';
import { BRAND_NAME } from '../config/brand';
import { useMe } from '../features/auth/use-auth';
import { useSite, whatsappLink } from '../features/site/use-site';
import { WhatsAppButton } from '../features/site/WhatsAppButton';
import { DURATION, EASE_OUT, pageEnter, transition, useEntrance } from '../lib/motion';
import { setTheme, useTheme } from '../lib/theme';
import { CartIsland } from '../features/cart/CartIsland';
import { cartPanel, useCart } from '../features/cart/cart-store';
import { UserMenu } from './UserMenu';

export function RootLayout() {
  const { pathname } = useLocation();
  const entering = useEntrance();
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#contenido"
        className="sr-only z-50 bg-ink px-4 py-2 font-semibold text-paper-raised focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Saltar al contenido
      </a>
      <Masthead />
      {/* tabIndex -1: el enlace "Saltar al contenido" le pasa el foco al destino. */}
      <main id="contenido" tabIndex={-1} className="flex-1 pb-8 outline-none">
        {/* Cada pantalla entra con un fundido corto; cambiar solo ?foto= no la vuelve a animar. */}
        <m.div
          key={pathname}
          {...pageEnter}
          initial={entering === false ? false : pageEnter.initial}
        >
          <Outlet />
        </m.div>
      </main>
      <Footer />
      <WhatsAppButton />
      <CartIsland />
      <ScrollRestoration />
    </div>
  );
}

/** Salas de la galería: anclas del inicio. */
const NAV = [
  { to: '/#eventos', label: 'Eventos' },
  { to: '/#servicios', label: 'Cobertura de eventos' },
  { to: '/#como-comprar', label: 'Cómo comprar' },
] as const;

/** Pasado este scroll, el encabezado se compacta. */
const COMPACT_AFTER_PX = 24;

function Masthead() {
  const entering = useEntrance();
  const { scrollY } = useScroll();
  const [compact, setCompact] = useState(false);
  useMotionValueEvent(scrollY, 'change', (y) => {
    setCompact(y > COMPACT_AFTER_PX);
  });

  return (
    <m.header
      initial={entering === false ? false : { y: '-100%', opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={transition(DURATION.base)}
      // La pared sigue detrás: el encabezado es el vinilo de entrada de la galería.
      className="sticky top-0 z-30 border-b border-rule bg-paper/92 backdrop-blur-sm"
    >
      <Container className="flex h-16 items-center gap-6">
        {/* Al bajar, la marca se achica y el encabezado se aquieta. */}
        <m.span
          className="block origin-left"
          animate={{ scale: compact ? 0.78 : 1 }}
          transition={transition(DURATION.base)}
        >
          <Link to="/" className="flex items-baseline gap-2 text-[1.45rem] display leading-none">
            {BRAND_NAME}
            <span className="text-sm font-medium tracking-normal text-ink-muted max-sm:hidden">
              fotografía
            </span>
          </Link>
        </m.span>
        <nav aria-label="Principal" className="hidden items-center gap-6 md:flex">
          {NAV.map((item, i) => (
            <m.span
              key={item.to}
              initial={entering === false ? false : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={transition(DURATION.slow, 0.15 + i * 0.06)}
            >
              <NavLink
                to={item.to}
                className="text-sm font-semibold text-ink-soft decoration-1 underline-offset-[6px] hover:text-ink hover:underline"
              >
                {item.label}
              </NavLink>
            </m.span>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <ThemeToggle />
          <CartButton />
          <AccountArea />
        </div>
      </Container>
      {/* En celular, las salas van en una segunda fila (en escritorio están junto a la marca). */}
      <nav
        aria-label="Principal"
        className="flex h-10 items-center gap-5 overflow-x-auto border-t border-rule px-4 text-sm font-semibold whitespace-nowrap text-ink-soft md:hidden"
      >
        {NAV.map((item) => (
          <NavLink key={item.to} to={item.to} className="hover:text-ink hover:underline">
            {item.label}
          </NavLink>
        ))}
      </nav>
      <ScrollProgress />
    </m.header>
  );
}

function AccountArea() {
  const { data, isPending } = useMe();
  const user = data?.user;

  if (isPending) return <span className="h-10 w-24" aria-hidden />;

  if (!user) {
    return (
      <>
        <ButtonLink to="/ingresar" variant="ghost" size="sm">
          Ingresar
        </ButtonLink>
        <ButtonLink to="/registro" variant="ink" size="sm">
          Crear cuenta
        </ButtonLink>
      </>
    );
  }

  return <UserMenu user={user} />;
}

/**
 * Luz de sala: alterna el tema claro y el oscuro. El ícono muestra el tema al que se pasa
 * (luna en el claro, sol en el oscuro) y gira al cambiar.
 */
function ThemeToggle() {
  const theme = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  const label = next === 'dark' ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro';
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        setTheme(next, { x: box.left + box.width / 2, y: box.top + box.height / 2 });
      }}
      className="relative grid size-10 place-items-center overflow-hidden text-ink hover:bg-paper-sunken"
    >
      <AnimatePresence initial={false} mode="popLayout">
        <m.span
          key={theme}
          initial={{ rotate: -90, scale: 0.4, opacity: 0 }}
          animate={{ rotate: 0, scale: 1, opacity: 1 }}
          exit={{ rotate: 90, scale: 0.4, opacity: 0 }}
          transition={{ duration: DURATION.slow, ease: EASE_OUT }}
          className="grid place-items-center"
        >
          {theme === 'dark' ? (
            <Sun aria-hidden className="size-5" />
          ) : (
            <Moon aria-hidden className="size-5" />
          )}
        </m.span>
      </AnimatePresence>
    </button>
  );
}

/**
 * Acceso al carrito en el encabezado: solo aparece con fotos elegidas (la isla de abajo es el
 * acceso principal; este queda a mano arriba, donde se busca un carrito). Abre el mismo panel.
 */
function CartButton() {
  const items = useCart();
  const { pathname, search } = useLocation();
  // Con el visor abierto, la isla no está y el visor ya tiene sus botones de compra. En las
  // páginas del pago tampoco: esa selección ya se está pagando.
  if (
    items.length === 0 ||
    new URLSearchParams(search).has('foto') ||
    pathname.startsWith('/pagos/')
  )
    return null;
  const count = items.length;
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={() => {
        cartPanel.set(true);
      }}
      className="relative grid size-10 place-items-center text-ink hover:bg-paper-sunken"
    >
      <ShoppingBag aria-hidden className="size-5" />
      <span
        aria-hidden
        className="absolute top-0.5 right-0.5 grid h-4.5 min-w-4.5 place-items-center bg-ink px-1 text-[0.7rem] leading-none font-bold text-paper-raised tabular-nums"
      >
        {count}
      </span>
      <span className="sr-only">
        Ver carrito ({count} {count === 1 ? 'foto' : 'fotos'})
      </span>
    </button>
  );
}

/** Pie: la salida de la galería, en grafito, con los datos de contacto. */
function Footer() {
  const year = new Date().getFullYear();
  const site = useSite().data;
  return (
    <footer className="mt-28 border-t border-line bg-paper-sunken text-ink">
      <Container className="grid gap-10 py-14 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div>
          <p className="text-3xl display">{BRAND_NAME}</p>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-soft">
            Fotografía de partidos, torneos y eventos. Elegí tus fotos, pagalas todas juntas con
            Mercado Pago y descargalas en calidad original, sin marca de agua.
          </p>
          {site?.whatsappNumber && (
            <a
              href={whatsappLink(site.whatsappNumber, 'Hola! Quiero consultar por una cobertura.')}
              target="_blank"
              rel="noreferrer"
              className="mt-6 inline-flex items-center gap-2 border-b border-ink/40 pb-1 text-sm font-semibold hover:border-ink"
            >
              Contratar una cobertura por WhatsApp
              <ArrowUpRight aria-hidden className="size-4" />
            </a>
          )}
        </div>
        <nav aria-label="Pie de página" className="grid content-start gap-2 text-sm font-semibold">
          <Link to="/#eventos" className="w-fit hover:underline">
            Eventos
          </Link>
          <Link to="/#servicios" className="w-fit hover:underline">
            Cobertura de eventos
          </Link>
          <Link to="/#como-comprar" className="w-fit hover:underline">
            Cómo comprar
          </Link>
          <Link to="/mis-fotos" className="w-fit hover:underline">
            Mis fotos
          </Link>
        </nav>
      </Container>
      <Container className="border-t border-line py-5 text-xs text-ink-muted">
        © {year} {BRAND_NAME}
      </Container>
    </footer>
  );
}
