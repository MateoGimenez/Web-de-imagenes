export type ButtonVariant = 'primary' | 'ink' | 'outline' | 'ghost' | 'danger' | 'light';
export type ButtonSize = 'sm' | 'md' | 'lg';

const BASE =
  'inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap select-none [&_svg]:shrink-0 ' +
  'transition-[background-color,color,border-color,transform,box-shadow] duration-200 ease-[var(--ease-out-expo)] ' +
  'active:translate-y-px disabled:pointer-events-none disabled:opacity-45 ' +
  'aria-disabled:pointer-events-none aria-disabled:opacity-45';

/**
 * Botones de galería: rectángulos de esquinas rectas. El principal es grafito (como el vinilo
 * de sala); los secundarios, filete fino. Sin halos ni pastillas.
 */
const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-club text-paper-raised shadow-[0_6px_16px_-10px_oklch(0_0_0/0.55)] hover:bg-club-deep hover:shadow-[0_10px_22px_-12px_oklch(0_0_0/0.6)]',
  ink: 'bg-club text-paper-raised hover:bg-club-deep',
  outline: 'border border-ink/70 text-ink hover:border-ink hover:bg-ink hover:text-paper-raised',
  ghost: 'text-ink underline-offset-4 hover:bg-paper-sunken',
  danger: 'border border-danger text-danger hover:bg-danger hover:text-paper-raised',
  light: 'bg-paper-raised text-ink hover:bg-paper-sunken',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-sm',
  md: 'h-11 px-5 text-[0.95rem]',
  lg: 'h-14 px-7 text-base',
};

/** Clases de botón (también sirven para un <Link> con aspecto de botón). */
export function buttonClasses(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  extra = '',
): string {
  return `${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${extra}`.trim();
}
