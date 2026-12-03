import type { SessionUser } from '@app/shared';
import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useToast } from '../components/ui/toast-context';
import { useLogout } from '../features/auth/use-auth';

interface MenuLink {
  to: string;
  label: string;
}

function menuLinks(user: SessionUser): MenuLink[] {
  return [
    { to: '/mis-fotos', label: 'Mis fotos' },
    { to: '/billetera', label: 'Billetera' },
    user.creatorHandle
      ? { to: '/creador', label: 'Panel de fotógrafo' }
      : { to: '/cuenta#fotografo', label: 'Soy fotógrafo' },
    { to: '/cuenta', label: 'Mi cuenta' },
    ...(user.role === 'ADMIN' ? [{ to: '/admin', label: 'Administración' }] : []),
  ];
}

/** Menú desplegable del usuario (escritorio y celular). Cierra con Esc o tocando afuera. */
export function UserMenu({ user }: { user: SessionUser }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const logout = useLogout();
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    }
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const initial = user.email.charAt(0).toUpperCase();

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => {
          setOpen((v) => !v);
        }}
        className="flex h-10 items-center gap-1.5 pr-1 pl-0.5 hover:bg-paper-sunken"
      >
        <span
          aria-hidden
          className="grid size-9 place-items-center bg-ink text-xl numeral text-paper"
        >
          {initial}
        </span>
        <span className="sr-only">Menú de {user.email}</span>
        <ChevronDown
          aria-hidden
          className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div
          id={menuId}
          className="absolute top-full right-0 z-40 mt-2 w-64 animate-toast-in border-2 border-ink bg-paper shadow-[0_16px_40px_-12px_oklch(0.2_0.03_262/0.35)]"
        >
          <p className="truncate border-b-2 border-ink px-4 py-3 text-sm text-ink-soft">
            {user.email}
          </p>
          <ul className="py-1">
            {menuLinks(user).map((link) => (
              <li key={link.to}>
                <Link
                  to={link.to}
                  onClick={() => {
                    setOpen(false);
                  }}
                  className="block px-4 py-2.5 font-semibold hover:bg-ticket focus-visible:bg-ticket"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled={logout.isPending}
            onClick={() => {
              logout.mutate(undefined, {
                onSuccess: () => {
                  toast({ tone: 'info', message: 'Cerraste sesión.' });
                  void navigate('/');
                },
              });
            }}
            className="block w-full border-t-2 border-ink px-4 py-3 text-left font-semibold hover:bg-paper-sunken disabled:opacity-50"
          >
            Salir
          </button>
        </div>
      )}
    </div>
  );
}
