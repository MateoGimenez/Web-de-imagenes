-- Devoluciones parciales: cuánto devolvió la pasarela en total (en centavos). No quita coins:
-- queda para que el equipo decida qué hacer.
ALTER TABLE "coin_purchases" ADD COLUMN "refunded_cents" INTEGER NOT NULL DEFAULT 0;
-- Contracargo que la plataforma ganó: la pasarela devolvió el dinero, pero las coins ya se habían
-- quitado. Queda marcado para que el equipo las devuelva con un ajuste.
ALTER TABLE "coin_purchases" ADD COLUMN "dispute_won_at" TIMESTAMP(3);

ALTER TABLE "coin_purchases" ADD CONSTRAINT "coin_purchases_refunded_cents_chk"
  CHECK ("refunded_cents" >= 0 AND "refunded_cents" <= "price_cents");
ALTER TABLE "coin_purchases" ADD CONSTRAINT "coin_purchases_dispute_won_chk"
  CHECK ("dispute_won_at" IS NULL OR "status" = 'REFUNDED');
