import type { z } from 'zod';

export type FieldErrors = Partial<Record<string, string>>;

type ParseResult<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

/** Lee un <form> y lo valida con el mismo esquema Zod que usa la API. */
export function parseForm<TSchema extends z.ZodType>(
  schema: TSchema,
  form: HTMLFormElement,
): ParseResult<z.infer<TSchema>> {
  return parseValues(schema, Object.fromEntries(new FormData(form)));
}

/** Valida valores sueltos (p. ej. un FormData ya armado) y junta un error por campo. */
export function parseValues<TSchema extends z.ZodType>(
  schema: TSchema,
  values: Record<string, unknown>,
): ParseResult<z.infer<TSchema>> {
  const result = schema.safeParse(values);
  if (result.success) return { ok: true, data: result.data };

  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const field = String(issue.path[0] ?? 'form');
    errors[field] ??= issue.message;
  }
  return { ok: false, errors };
}

/**
 * Solo acepta rutas internas para redirigir después del login.
 * Evita "open redirects" del tipo ?next=https://sitio-malicioso.com o ?next=//sitio.com
 */
export function safeNextPath(next: string | null): string {
  if (!next?.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  return next;
}

/**
 * Después de mostrar errores de validación, lleva el foco al primer campo marcado como inválido
 * (así el lector de pantalla lee la etiqueta y el error). Espera un cuadro para que React pinte
 * los `aria-invalid` nuevos.
 */
export function focusFirstInvalid(form: HTMLFormElement): void {
  requestAnimationFrame(() => {
    form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  });
}
