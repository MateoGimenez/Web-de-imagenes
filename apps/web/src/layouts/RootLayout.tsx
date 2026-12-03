import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router';
import { ButtonLink } from '../components/ui/Button';
import { Container } from '../components/ui/Layout';
import { BRAND_NAME } from '../config/brand';
import { useMe } from '../features/auth/use-auth';
import { formatCoins } from '../features/wallet/format';
import { useWallet } from '../features/wallet/use-wallet';
import { UserMenu } from './UserMenu';

export function RootLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#contenido"
        className="sr-only z-50 bg-ticket px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Saltar al contenido
      </a>
      <Masthead />
      <main id="contenido" className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <ScrollRestoration />
    </div>
  );
}

function Masthead() {
  return (
    <header className="sticky top-0 z-30 border-b-[3px] border-ink bg-paper">
      <Container className="flex h-16 items-center gap-6">
        <Link to="/" className="text-[2rem] display leading-none tracking-tight">
          {BRAND_NAME}
        </Link>
        <nav aria-label="Principal" className="hidden sm:block">
          <NavLink
            to="/#fotografos"
            className="text-sm font-semibold underline-offset-[6px] hover:underline"
          >
            Fotógrafos
          </NavLink>
        </nav>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <AccountArea />
        </div>
      </Container>
    </header>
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
        className="flex h-9 items-center gap-2 bg-ticket px-4 text-lg numeral ticket-notch hover:bg-ticket-deep"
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
    <footer className="mt-24 border-t-[3px] border-ink">
      <Container className="flex flex-wrap items-end justify-between gap-6 py-8">
        <div>
          <p className="text-4xl display">{BRAND_NAME}</p>
          <p className="mt-2 max-w-md text-sm text-ink-soft">
            Las fotos de pago se ven con marca de agua hasta que las desbloqueás con coins.
          </p>
        </div>
        <nav
          aria-label="Pie de página"
          className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold"
        >
          <Link to="/#fotografos" className="hover:underline">
            Fotógrafos
          </Link>
          <Link to="/mis-fotos" className="hover:underline">
            Mis fotos
          </Link>
          <Link to="/billetera" className="hover:underline">
            Billetera
          </Link>
          <span className="text-ink-muted">© {year}</span>
        </nav>
      </Container>
    </footer>
  );
}
