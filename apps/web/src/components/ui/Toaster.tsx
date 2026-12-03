import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ToastContext, type ToastInput, type ToastTone } from './toast-context';

interface Toast {
  id: number;
  tone: ToastTone;
  message: string;
}

const DURATION_MS = 5000;
const ICONS: Record<ToastTone, ReactNode> = {
  success: <CircleCheck aria-hidden className="size-5 shrink-0 text-ticket" />,
  error: <CircleAlert aria-hidden className="size-5 shrink-0 text-[oklch(0.75_0.15_27)]" />,
  info: <Info aria-hidden className="size-5 shrink-0 text-club-ink" />,
};

/**
 * Avisos breves. Se dibujan en un "popover" para quedar por encima de los modales
 * (que también viven en la capa superior del navegador).
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const layer = useRef<HTMLDivElement>(null);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    ({ tone = 'success', message }: ToastInput) => {
      const id = nextId.current++;
      setToasts((current) => [...current.slice(-2), { id, tone, message }]);
      setTimeout(() => {
        dismiss(id);
      }, DURATION_MS);
    },
    [dismiss],
  );

  // Se vuelve a mostrar el popover en cada aviso para que quede arriba de todo.
  useEffect(() => {
    const el = layer.current;
    if (!el || typeof el.showPopover !== 'function') return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (toasts.length > 0) el.showPopover();
  }, [toasts]);

  return (
    <ToastContext value={toast}>
      {children}
      <div
        ref={layer}
        popover="manual"
        aria-live="polite"
        className="inset-auto bottom-4 left-1/2 m-0 w-[min(28rem,calc(100%-1.5rem))] -translate-x-1/2 overflow-visible bg-transparent p-0"
      >
        <ul className="space-y-2">
          {toasts.map((t) => (
            <li
              key={t.id}
              role={t.tone === 'error' ? 'alert' : 'status'}
              className="flex animate-toast-in items-start gap-3 bg-ink px-4 py-3 text-paper shadow-[0_12px_32px_-8px_oklch(0.2_0.03_262/0.45)]"
            >
              {ICONS[t.tone]}
              <p className="min-w-0 flex-1 text-[0.95rem] font-medium">{t.message}</p>
              <button
                type="button"
                onClick={() => {
                  dismiss(t.id);
                }}
                className="-m-1 grid size-7 shrink-0 place-items-center text-paper/80 hover:text-paper"
              >
                <X aria-hidden className="size-4" />
                <span className="sr-only">Cerrar aviso</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </ToastContext>
  );
}
