import { expect } from '@playwright/test';

/** Lee los emails que mandó la API desde la bandeja de Mailpit. */
const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://localhost:8025';

interface MailpitSearch {
  messages: { ID: string }[];
}
interface MailpitMessage {
  Text: string;
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${MAILPIT_URL}${path}`);
  if (!response.ok) throw new Error(`Mailpit respondió ${String(response.status)} en ${path}`);
  return (await response.json()) as T;
}

/**
 * Espera el último email que recibió `to` y devuelve el enlace que contiene `path`, solo
 * con ruta y query: así funciona aunque APP_URL sea otro dominio (p. ej. el de producción).
 */
export async function linkFromLatestEmail(to: string, path: string): Promise<string> {
  let text = '';
  await expect
    .poll(
      async () => {
        const query = encodeURIComponent(`to:"${to}"`);
        const search = await getJson<MailpitSearch>(`/api/v1/search?query=${query}&limit=1`);
        const latest = search.messages[0];
        if (!latest) return false;
        text = (await getJson<MailpitMessage>(`/api/v1/message/${latest.ID}`)).Text;
        return text.includes(path);
      },
      { message: `esperando el email con ${path} para ${to}`, timeout: 15_000 },
    )
    .toBe(true);

  const match = new RegExp(`https?://[^\\s]+(${path}[^\\s]*)`).exec(text);
  if (!match?.[1]) throw new Error(`El email no trae un enlace a ${path}`);
  return match[1];
}
