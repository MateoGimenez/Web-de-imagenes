import { PaymentProviderError } from './payment-provider.js';

/** `fetch` inyectable: en los tests se reemplaza por una pasarela falsa (sin red). */
export type FetchFn = typeof fetch;

const TIMEOUT_MS = 10_000;

/**
 * Pedido HTTP a la API de una pasarela. Devuelve el JSON de la respuesta.
 * Cualquier falla (red, timeout, HTTP no 2xx, JSON inválido) se convierte en PaymentProviderError.
 */
export async function requestJson(
  fetchFn: FetchFn,
  label: string,
  url: string,
  init: RequestInit,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchFn(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    throw new PaymentProviderError(`${label}: sin respuesta`, { cause: error });
  }
  const text = await response.text();
  if (!response.ok) {
    // Se recorta: el cuerpo va a los logs y no necesitamos más que el comienzo.
    throw new PaymentProviderError(
      `${label}: HTTP ${String(response.status)} ${text.slice(0, 300)}`,
    );
  }
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new PaymentProviderError(`${label}: respuesta no es JSON`, { cause: error });
  }
}

/**
 * Lee cabeceras de firma con el formato `clave=valor,clave=valor` (Stripe y Mercado Pago).
 * Una clave puede repetirse (Stripe manda varios `v1` cuando se rota el secreto).
 */
export function parseSignatureHeader(header: unknown): Map<string, string[]> {
  const parts = new Map<string, string[]>();
  if (typeof header !== 'string') return parts;
  for (const part of header.split(',')) {
    const index = part.indexOf('=');
    if (index <= 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    parts.set(key, [...(parts.get(key) ?? []), value]);
  }
  return parts;
}

/** Timestamp Unix (segundos) dentro de la tolerancia. */
export function isFreshTimestamp(timestamp: number, nowSeconds: number, tolerance: number) {
  return Number.isSafeInteger(timestamp) && Math.abs(nowSeconds - timestamp) <= tolerance;
}
