import { m, useMotionValueEvent, useScroll } from 'motion/react';
import { useState } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { ScrollProgress } from '../components/motion/ScrollProgress';
import { ButtonLink } from '../components/ui/Button';
import { Container } from '../components/ui/Layout';
import { BRAND_NAME } from '../config/brand';
import { useMe } from '../features/auth/use-auth';
import { formatCoins } from '../features/wallet/format';
import { useWallet } from '../features/wallet/use-wallet';
import { WhatsAppButton } from '../features/site/WhatsAppButton';
import { DURATION, pageEnter, transition, useEntrance } from '../lib/motion';
import { UserMenu } from './UserMenu';

export function RootLayout() {
  const { pathname } = useLocation();
  const entering = useEntrance();
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#contenido"
        className="sr-only z-50 bg-ticket px-4 py-2 font-semibold text-night focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Saltar al contenido
      </a>
      <Masthead />
      {/* tabIndex -1: el enlace "Saltar al contenido" le pasa el foco al destino. */}
      <main id="contenido" tabIndex={-1} className="flex-1 outline-none">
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
      <ScrollRestoration />
    </div>
  );
}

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
      // Translúcido con desenfoque: al bajar, las fotos pasan por detrás sin tapar la navegación.
      className="sticky top-0 z-30 border-b border-rule bg-paper/80 backdrop-blur-md"
    >
      <Container className="flex h-16 items-center gap-6">
        {/* Al bajar, la marca se achica y el encabezado se aquieta. */}
        <m.span
          className="block origin-left"
          animate={{ scale: compact ? 0.78 : 1 }}
          transition={transition(DURATION.base)}
        >
          <Link to="/" className="flex items-center gap-2 text-2xl display leading-none">
            <span aria-hidden className="size-2.5 rounded-full bg-neon" />
            {BRAND_NAME}
          </Link>
        </m.span>
        <nav aria-label="Principal" className="hidden sm:block">
          <NavLink to="/#eventos" className="text-sm font-semibold text-ink-soft hover:text-neon">
            Eventos
          </NavLink>
        </nav>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <AccountArea />
        </div>
      </Container>
      <ScrollProgress />
    </m.header>
  );
}

function AccountArea() {
  const { data, isPending } = useMe();
  const user = data?.user;
  const wallet = useWallet(Boolean(user));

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

  return (
    <>
      <Link
        to="/billetera"
        className="flex h-9 items-center gap-2 rounded-full bg-ticket px-4 text-base numeral text-night hover:bg-ticket-deep"
      >
        <span className="sr-only">Saldo:</span>
        {wallet.data ? formatCoins(wallet.data.wallet.balanceCoins) : '— coins'}
      </Link>
      <UserMenu user={user} />
    </>
  );
}

function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="mt-24 border-t border-line">
      <Container className="flex flex-wrap items-end justify-between gap-6 py-8">
        <div>
          <p className="text-3xl display">{BRAND_NAME}</p>
          <p className="mt-2 max-w-md text-sm text-ink-soft">
            Las fotos se ven con marca de agua hasta que las desbloqueás con coins. Las coins se
            cargan por transferencia.
          </p>
        </div>
        <nav
          aria-label="Pie de página"
          className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold"
        >
          <Link to="/#eventos" className="hover:text-neon">
            Eventos
          </Link>
          <Link to="/mis-fotos" className="hover:text-neon">
            Mis fotos
          </Link>
          <Link to="/billetera" className="hover:text-neon">
            Billetera
          </Link>
          <span className="text-ink-muted">© {year}</span>
        </nav>
      </Container>
    </footer>
  );
}
