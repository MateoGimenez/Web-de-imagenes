-- AlterEnum
ALTER TYPE "CoinTransactionType" ADD VALUE 'PURCHASE_REVERSAL';

-- AlterTable
ALTER TABLE "coin_purchases" ADD COLUMN     "refunded_at" TIMESTAMP(3),
ADD COLUMN     "unrecovered_coins" INTEGER NOT NULL DEFAULT 0;

-- =====================================================================
-- Reglas de integridad para devoluciones y contracargos.
-- =====================================================================

-- El signo del movimiento tiene que coincidir con su tipo (ahora con PURCHASE_REVERSAL, que resta).
-- Se compara como texto: un valor de enum recién agregado no se puede usar en la misma transacción.
ALTER TABLE "coin_transactions" DROP CONSTRAINT "coin_transactions_sign_matches_type_chk";
ALTER TABLE "coin_transactions" ADD CONSTRAINT "coin_transactions_sign_matches_type_chk" CHECK (
  ("type"::text IN ('PURCHASE', 'UNLOCK_EARN', 'REFUND') AND "amount" > 0) OR
  ("type"::text IN ('UNLOCK_SPEND', 'FEE', 'PAYOUT', 'PURCHASE_REVERSAL') AND "amount" < 0) OR
  ("type"::text = 'ADJUSTMENT')
);

-- Lo no recuperado nunca es negativo ni mayor que lo comprado.
ALTER TABLE "coin_purchases" ADD CONSTRAINT "coin_purchases_unrecovered_range_chk"
  CHECK ("unrecovered_coins" >= 0 AND "unrecovered_coins" <= "coins");

-- Una compra revertida siempre tiene fecha de reversión; y solo las revertidas pueden tenerla.
ALTER TABLE "coin_purchases" ADD CONSTRAINT "coin_purchases_refunded_has_date_chk" CHECK (
  ("status" = 'REFUNDED') = ("refunded_at" IS NOT NULL)
);
