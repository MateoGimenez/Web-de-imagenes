import type { CoinTransaction } from '@app/shared';

/** "$ 1.500,00" a partir de centavos enteros (nunca se opera con decimales). */
export function formatMoney(priceCents: number, currency: string): string {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency }).format(priceCents / 100);
}

/** "1 coin" / "25 coins" (con separador de miles). */
export function formatCoins(coins: number): string {
  const amount = new Intl.NumberFormat('es-AR').format(coins);
  return `${amount} ${Math.abs(coins) === 1 ? 'coin' : 'coins'}`;
}

/** Movimiento con signo: "+100 coins" / "−25 coins". */
export function formatMovement(amount: number): string {
  return `${amount > 0 ? '+' : '−'}${formatCoins(Math.abs(amount))}`;
}

const TRANSACTION_LABELS: Record<CoinTransaction['type'], string> = {
  PURCHASE: 'Compra de coins',
  UNLOCK_SPEND: 'Desbloqueo',
  UNLOCK_EARN: 'Venta',
  FEE: 'Comisión de la plataforma',
  REFUND: 'Devolución',
  ADJUSTMENT: 'Ajuste',
  PAYOUT: 'Retiro',
  PURCHASE_REVERSAL: 'Compra devuelta',
};

export function transactionLabel(tx: Pick<CoinTransaction, 'type' | 'image'>): string {
  const label = TRANSACTION_LABELS[tx.type];
  return tx.image ? `${label}: ${tx.image.title}` : label;
}
