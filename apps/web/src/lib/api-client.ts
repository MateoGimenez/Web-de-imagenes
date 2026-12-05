import { apiErrorSchema, csrfResponseSchema } from '@app/shared';
import type { z } from 'zod';

/** Error de la API con el código y el mensaje que devolvió el servidor. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface RequestOptions<TSchema extends z.ZodType> {
  method?: Method;
  /** Objeto (se envía como JSON) o FormData (para subir archivos). */
  body?: unknown;
  /** Esquema para validar la respuesta. Si se omite, la respuesta se ignora. */
  schema?: TSchema;
  /** Códigos no-2xx cuyo cuerpo es parte del contrato (p. ej. /health con 503). */
  acceptedStatuses?: readonly number[];
  /** Caché HTTP del navegador para este pedido ('no-cache' revalida aunque no haya vencido). */
  cache?: RequestCache;
}

// El token CSRF se pide una vez y se reutiliza. Si el servidor lo rechaza, se pide de nuevo.
let csrfTokenPromise: Promise<string> | undefined;

function getCsrfToken(): Promise<string> {
  csrfTokenPromise ??= fetch('/api/auth/csrf', { credentials: 'include' })
    .then(async (res) => csrfResponseSchema.parse(await res.json()).csrfToken)
    .catch((error: unknown) => {
      csrfTokenPromise = undefined;
      throw error;
    });
  return csrfTokenPromise;
}

async function toApiError(response: Response): Promise<ApiError> {
  const parsed = apiErrorSchema.safeParse(await response.json().catch(() => null));
  return parsed.success
    ? new ApiError(response.status, parsed.data.error.code, parsed.data.error.message)
    : new ApiError(response.status, 'UNKNOWN', 'Algo salió mal. Probá de nuevo.');
}

async function send(
  method: Method,
  path: string,
  body: unknown,
  cache?: RequestCache,
): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (method !== 'GET') headers['X-CSRF-Token'] = await getCsrfToken();
  // Con FormData (subida de archivos) el navegador arma el Content-Type con su "boundary".
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';

  return fetch(`/api${path}`, {
    method,
    credentials: 'include',
    headers,
    ...(body !== undefined && { body: isForm ? body : JSON.stringify(body) }),
    ...(cache && { cache }),
  });
}

/**
 * Pedido a la API. Agrega el token CSRF en los métodos que modifican datos,
 * reintenta una vez si el token venció y valida la respuesta con Zod.
 */
export async function apiRequest<TSchema extends z.ZodType>(
  path: string,
  { method = 'GET', body, schema, acceptedStatuses = [], cache }: RequestOptions<TSchema> = {},
): Promise<z.infer<TSchema>> {
  let response = await send(method, path, body, cache);

  if (response.status === 403 && method !== 'GET') {
    const error = await toApiError(response.clone());
    if (error.code === 'CSRF_INVALID') {
      csrfTokenPromise = undefined;
      response = await send(method, path, body, cache);
    }
  }

  if (!response.ok && !acceptedStatuses.includes(response.status)) {
    throw await toApiError(response);
  }

  if (!schema || response.status === 204) return undefined as z.infer<TSchema>;
  return schema.parse(await response.json());
}

/** Mensaje para mostrarle al usuario a partir de cualquier error. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return 'No pudimos conectar con el servidor. Probá de nuevo.';
}
