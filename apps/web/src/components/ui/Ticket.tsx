import type { ImageAccess } from '@app/shared';
import { formatCoins } from '../../features/wallet/format';

/**
 * Entrada amarilla con troquel a los costados: el precio de una foto (o un paquete).
 * `tearing` dispara la animación de "cortar la entrada" al desbloquear.
 */
export function PriceTicket({
  coins,
  size = 'md',
  tearing = false,
}: {
  coins: number;
  size?: 'sm' | 'md' | 'lg';
  tearing?: boolean;
}) {
  const sizes = {
    sm: 'h-6 px-2.5 text-[0.95rem]',
    md: 'h-8 px-3.5 text-lg',
    lg: 'h-12 px-5 text-3xl',
  } as const;
  return (
    <span
      className={`inline-flex shrink-0 items-center bg-ticket numeral whitespace-nowrap text-night uppercase ticket-notch ${sizes[size]} ${tearing ? 'animate-stub-tear' : ''}`}
    >
      {formatCoins(coins)}
    </span>
  );
}

/** Sello de goma: "TUYA", "GRATIS", "TU FOTO". */
export function Stamp({
  children,
  tone = 'club',
  animate = false,
  size = 'md',
}: {
  children: string;
  tone?: 'club' | 'ink' | 'light';
  animate?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const tones = {
    club: 'border-club text-neon',
    ink: 'border-line text-ink',
    light: 'border-paper text-paper',
  } as const;
  const sizes = {
    sm: 'h-6 px-2 text-[0.95rem]',
    md: 'h-8 px-3 text-lg',
    lg: 'h-12 px-4 text-3xl',
  } as const;
  return (
    <span
      className={`inline-flex shrink-0 -rotate-[4deg] items-center border numeral whitespace-nowrap uppercase ${tones[tone]} ${sizes[size]} ${animate ? 'animate-stamp-in' : ''}`}
    >
      {children}
    </span>
  );
}

/** Marca de acceso de una foto: gratis, precio, tuya (la compraste) o tu foto (sos el autor). */
export function AccessMark({
  access,
  priceCoins,
  size = 'md',
  onDark = false,
}: {
  access: ImageAccess;
  priceCoins: number | null;
  size?: 'sm' | 'md' | 'lg';
  onDark?: boolean;
}) {
  switch (access) {
    case 'locked':
      return <PriceTicket coins={priceCoins ?? 0} size={size} />;
    case 'unlocked':
      return (
        <Stamp size={size} tone={onDark ? 'light' : 'club'}>
          Tuya
        </Stamp>
      );
    case 'owner':
      return (
        <Stamp size={size} tone={onDark ? 'light' : 'ink'}>
          Tu foto
        </Stamp>
      );
    case 'free':
      return (
        <span
          className={`inline-flex shrink-0 items-center border numeral whitespace-nowrap uppercase ${onDark ? 'border-paper/70 text-paper' : 'border-line text-ink'} ${size === 'sm' ? 'h-6 px-2 text-[0.95rem]' : size === 'lg' ? 'h-12 px-4 text-3xl' : 'h-8 px-3 text-lg'}`}
        >
          Gratis
        </span>
      );
  }
}
