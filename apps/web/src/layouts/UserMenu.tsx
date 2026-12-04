import type { SessionUser } from '@app/shared';
import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useToast } from '../components/ui/toast-context';
import { useLogout } from '../features/auth/use-auth';
import { useSite } from '../features/site/use-site';

interface MenuLink {
  to: string;
  label: string;
}

function menuLinks(user: SessionUser, creatorSignupOpen: boolean): MenuLink[] {
  return [
    { to: '/cuenta', label: 'Mi cuenta' },
    { to: '/mis-fotos', label: 'Mis fotos' },
    { to: '/cuenta?seccion=compras', label: 'Mis compras' },
    // Un solo fotógrafo: el panel lo ve él (o el admin que todavía no activó su perfil).
    ...(user.creatorHandle
      ? [{ to: '/creador', label: 'Panel de fotógrafo' }]
      : user.role === 'ADMIN' || creatorSignupOpen
        ? [{ to: '/cuenta#fotografo', label: 'Activar perfil de fotógrafo' }]
        : []),
    ...(user.role === 'ADMIN' ? [{ to: '/admin', label: 'Administración' }] : []),
  ];
}

/** Menú desplegable del usuario (escritorio y celular). Cierra con Esc o tocando afuera. */
export function UserMenu({ user }: { user: SessionUser }) {
  const [open, setOpen] = useState(false);
  const site = useSite().data;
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
          className="grid size-9 place-items-center bg-ink text-base font-semibold text-paper-raised"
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
          className="absolute top-full right-0 z-40 mt-2 w-64 animate-toast-in border border-line bg-paper-raised shadow-[0_18px_40px_-18px_oklch(0_0_0/0.35)]"
        >
          <p className="truncate border-b border-line px-4 py-3 text-sm text-ink-soft">
            {user.email}
          </p>
          <ul className="py-1">
            {menuLinks(user, site?.creatorSignupOpen ?? false).map((link) => (
              <li key={link.to}>
                <Link
                  to={link.to}
                  onClick={() => {
                    setOpen(false);
                  }}
                  className="block px-4 py-2.5 font-semibold hover:bg-paper-sunken focus-visible:bg-paper-sunken"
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
            className="block w-full border-t border-line px-4 py-3 text-left font-semibold hover:bg-paper-sunken disabled:opacity-50"
          >
            Salir
          </button>
        </div>
      )}
    </div>
  );
}
