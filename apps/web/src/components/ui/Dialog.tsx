import { X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef } from 'react';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  /** Ancho máximo del panel. */
  size?: 'sm' | 'md' | 'lg';
}

const SIZES = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl' } as const;

/**
 * Modal accesible con <dialog> nativo: atrapa el foco, cierra con Esc y
 * devuelve el foco al botón que lo abrió.
 */
export function Dialog({ open, onClose, title, children, size = 'md' }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // Clic en el fondo oscuro (fuera del panel) = cerrar.
        if (event.target === event.currentTarget) onClose();
      }}
      className={`m-auto w-[calc(100%-1.5rem)] ${SIZES[size]} max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-card border border-line bg-paper-raised p-0 text-ink shadow-[0_24px_64px_-16px_oklch(0_0_0/0.7)] backdrop:bg-night/80 backdrop:backdrop-blur-sm open:animate-toast-in`}
    >
      {open && (
        <>
          <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-rule bg-paper-raised px-5 pt-5 pb-4">
            <h2 id={titleId} className="text-2xl display sm:text-3xl">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="-mt-1 -mr-2 grid size-10 shrink-0 place-items-center rounded-full hover:bg-paper-sunken"
            >
              <X aria-hidden className="size-5" />
              <span className="sr-only">Cerrar</span>
            </button>
          </header>
          <div className="space-y-5 p-5">{children}</div>
        </>
      )}
    </dialog>
  );
}
