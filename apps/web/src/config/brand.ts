/**
 * Nombre de la plataforma. PENDIENTE del cliente: se cambia con VITE_BRAND_NAME
 * (en el `.env` de la raíz) sin tocar código.
 */
export const BRAND_NAME: string =
  (import.meta.env.VITE_BRAND_NAME as string | undefined) ?? 'Tribuna';
