import type { z } from 'zod';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * GET a la API validando la respuesta con un esquema Zod compartido.
 * `credentials: 'include'` deja lista la cookie de sesión para la etapa 2.
 * `acceptedStatuses` permite leer el cuerpo de respuestas no-2xx que son parte del contrato
 * (por ejemplo, /health devuelve 503 con un JSON válido cuando la base está caída).
 */
export async function apiGet<TSchema extends z.ZodType>(
  path: string,
  schema: TSchema,
  acceptedStatuses: readonly number[] = [],
): Promise<z.infer<TSchema>> {
  const response = await fetch(`/api${path}`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok && !acceptedStatuses.includes(response.status)) {
    throw new ApiError(response.status, `La API respondió ${response.status}`);
  }

  return schema.parse(await response.json());
}
