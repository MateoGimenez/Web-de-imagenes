/**
 * Número de "formación" de una foto. La galería viene de la más nueva a la más vieja,
 * así que la más vieja es la Nº 1 y el número no cambia cuando se suben fotos nuevas.
 */
export function photoNumber(total: number, index: number): number {
  return Math.max(1, Math.max(total, index + 1) - index);
}

/** "07", "48", "120": siempre al menos dos dígitos, como en un programa. */
export function formatPhotoNumber(n: number): string {
  return String(n).padStart(2, '0');
}
