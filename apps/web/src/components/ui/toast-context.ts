import { createContext, useContext } from 'react';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastInput {
  tone?: ToastTone;
  message: string;
}

export const ToastContext = createContext<((toast: ToastInput) => void) | null>(null);

/** Muestra un aviso breve abajo de la pantalla: `toast({ message: '¡Listo!' })`. */
export function useToast(): (toast: ToastInput) => void {
  const toast = useContext(ToastContext);
  if (!toast) throw new Error('useToast necesita <ToastProvider>');
  return toast;
}
