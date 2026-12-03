import { Link, Outlet, useNavigate } from 'react-router';
import { useLogout, useMe } from '../features/auth/use-auth';
import { formatCoins } from '../features/wallet/format';
import { useWallet } from '../features/wallet/use-wallet';

/** Estructura mínima. El diseño definitivo se hace en la etapa 6. */
export function RootLayout() {
  return (
    <div className="min-h-dvh bg-neutral-100 text-neutral-900">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/" className="font-semibold">
            Web de imágenes
          </Link>
          <UserMenu />
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}

function UserMenu() {
  const { data, isPending } = useMe();
  const logout = useLogout();
  const navigate = useNavigate();
  const wallet = useWallet(Boolean(data?.user));

  if (isPending) return null;

  if (!data?.user) {
    return (
      <nav className="flex gap-4 text-sm">
        <Link to="/ingresar">Ingresar</Link>
        <Link to="/registro" className="font-medium">
          Crear cuenta
        </Link>
      </nav>
    );
  }

  return (
    <nav className="flex items-center gap-4 text-sm">
      {data.user.creatorHandle && <Link to="/creador">Panel</Link>}
      {wallet.data && (
        <Link to="/cuenta" className="font-medium tabular-nums">
          {formatCoins(wallet.data.wallet.balanceCoins)}
        </Link>
      )}
      <Link to="/cuenta">{data.user.email}</Link>
      <button
        type="button"
        disabled={logout.isPending}
        onClick={() => {
          logout.mutate(undefined, { onSuccess: () => void navigate('/') });
        }}
        className="underline"
      >
        Salir
      </button>
    </nav>
  );
}
