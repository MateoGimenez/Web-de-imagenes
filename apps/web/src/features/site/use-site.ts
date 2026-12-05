import { siteInfoSchema } from '@app/shared';
import { type QueryClient, useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api-client';

/**
 * Datos públicos del sitio: WhatsApp, el fotógrafo, la moneda, los descuentos por cantidad y las
 * fotos que el dueño eligió para la web.
 */
export const SITE_KEY = ['site'] as const;

/**
 * Vuelve a pedir /api/site después de que el dueño cambia algo (fotos de la web, descuentos).
 * La respuesta lleva `Cache-Control: private, max-age=60`: un refetch común la sacaría de la
 * caché del navegador y mostraría lo anterior hasta un minuto. Con 'no-cache' el navegador
 * revalida (ETag) y guarda la versión nueva, también para la próxima vez que se cargue la web.
 */
export function refreshSite(queryClient: QueryClient) {
  return queryClient.query({
    queryKey: SITE_KEY,
    queryFn: () => apiRequest('/site', { schema: siteInfoSchema, cache: 'no-cache' }),
    staleTime: 0,
  });
}

export function useSite() {
  return useQuery({
    queryKey: SITE_KEY,
    queryFn: () => apiRequest('/site', { schema: siteInfoSchema }),
    staleTime: 10 * 60_000,
  });
}

/** Enlace a un chat de WhatsApp con un mensaje ya escrito. */
export function whatsappLink(number: string, text?: string): string {
  const query = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${number}${query}`;
}
