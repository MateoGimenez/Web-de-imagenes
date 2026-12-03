/**
 * Nombre de la plataforma. PENDIENTE del cliente: se cambia con VITE_BRAND_NAME
 * (en el `.env` de la raíz) sin tocar código. Si está vacía, se usa el nombre provisorio.
 */
const fromEnv = (import.meta.env.VITE_BRAND_NAME as string | undefined)?.trim() ?? '';
export const BRAND_NAME: string = fromEnv.length > 0 ? fromEnv : 'Tribuna';
