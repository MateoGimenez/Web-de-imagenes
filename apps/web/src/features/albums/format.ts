const dateFormat = new Intl.DateTimeFormat('es-AR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "2026-11-21" → "21 de noviembre de 2026". */
export function formatEventDate(date: string): string {
  return dateFormat.format(new Date(`${date}T00:00:00Z`));
}
