import { MessageCircle } from 'lucide-react';
import { m } from 'motion/react';
import { useLocation } from 'react-router';
import { DURATION, transition, useEntrance } from '../../lib/motion';
import { useSite, whatsappLink } from './use-site';

/**
 * Botón flotante de consultas por WhatsApp, en todas las pantallas. No aparece si no hay
 * número configurado, ni en el visor de fotos (?foto=), donde taparía la foto.
 * Grafito como el resto de las acciones: el único color fuerte de la galería es el punto rojo.
 */
export function WhatsAppButton() {
  const site = useSite().data;
  const { search } = useLocation();
  const initial = useEntrance();
  if (!site?.whatsappNumber || new URLSearchParams(search).has('foto')) return null;

  return (
    <m.a
      href={whatsappLink(site.whatsappNumber, 'Hola! Tengo una consulta sobre las fotos.')}
      target="_blank"
      rel="noreferrer"
      initial={initial === false ? false : { opacity: 0, y: 16, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={transition(DURATION.slow, 0.6)}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.95 }}
      className="fixed right-4 bottom-4 z-40 flex h-12 items-center gap-2 bg-club px-3.5 text-sm font-semibold text-paper-raised shadow-[0_12px_28px_-14px_oklch(0_0_0/0.5)] hover:bg-club-deep sm:right-6 sm:bottom-6"
    >
      <MessageCircle aria-hidden className="size-5" />
      <span className="max-lg:sr-only">Consultas</span>
      <span className="sr-only"> por WhatsApp (se abre en otra pestaña)</span>
    </m.a>
  );
}
