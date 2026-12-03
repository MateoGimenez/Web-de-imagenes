type QueryValue = string | number | boolean | undefined | null;

/** Arma "?a=1&b=x" salteando los valores vacíos. Sin parámetros devuelve "". */
export function queryString(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '' || value === false) continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}
