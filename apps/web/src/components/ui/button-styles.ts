export type ButtonVariant = 'primary' | 'ink' | 'outline' | 'ghost' | 'danger' | 'light';
export type ButtonSize = 'sm' | 'md' | 'lg';

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap select-none [&_svg]:shrink-0 ' +
  'transition-[background-color,color,border-color,transform,box-shadow] duration-200 ease-[var(--ease-out-expo)] ' +
  'active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 ' +
  'aria-disabled:pointer-events-none aria-disabled:opacity-50';

const VARIANTS: Record<ButtonVariant, string> = {
  // La acción principal lleva una sombra violeta con caída (no un halo plano).
  primary:
    'bg-club text-white shadow-[0_8px_24px_-8px_var(--color-club)] hover:bg-club-deep hover:shadow-[0_12px_32px_-8px_var(--color-club)]',
  ink: 'bg-ink text-night hover:bg-neon',
  outline: 'border border-line text-ink hover:border-neon hover:text-neon',
  ghost: 'text-ink hover:bg-paper-sunken',
  danger: 'border border-danger text-danger hover:bg-danger hover:text-night',
  light: 'bg-ink text-night hover:bg-neon',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-sm',
  md: 'h-11 px-5 text-[0.95rem]',
  lg: 'h-14 px-7 text-lg',
};

/** Clases de botón (también sirven para un <Link> con aspecto de botón). */
export function buttonClasses(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  extra = '',
): string {
  return `${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${extra}`.trim();
}
