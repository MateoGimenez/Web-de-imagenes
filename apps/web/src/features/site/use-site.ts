import { siteInfoSchema } from '@app/shared';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api-client';

/**
 * Datos públicos del sitio: WhatsApp, el fotógrafo, la moneda, los descuentos por cantidad y las
 * fotos que el dueño eligió para la web.
 */
export function useSite() {
  return useQuery({
    queryKey: ['site'],
    queryFn: () => apiRequest('/site', { schema: siteInfoSchema }),
    staleTime: 10 * 60_000,
  });
}

/** Enlace a un chat de WhatsApp con un mensaje ya escrito. */
export function whatsappLink(number: string, text?: string): string {
  const query = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${number}${query}`;
}
