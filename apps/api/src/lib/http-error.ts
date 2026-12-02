/** Error con código HTTP que el manejador de errores convierte en una respuesta JSON segura. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'HttpError';
  }
}

export const unauthorized = (message = 'Tenés que iniciar sesión') =>
  new HttpError(401, 'UNAUTHORIZED', message);

export const forbidden = (code = 'FORBIDDEN', message = 'No tenés permiso para hacer esto') =>
  new HttpError(403, code, message);

export const badRequest = (code: string, message: string) => new HttpError(400, code, message);

export const conflict = (code: string, message: string) => new HttpError(409, code, message);
