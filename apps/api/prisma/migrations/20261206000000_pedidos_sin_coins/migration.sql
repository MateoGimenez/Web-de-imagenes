-- Fotos en pesos y pedidos con Mercado Pago: se elimina todo el sistema de coins
-- (billeteras, libro contable, paquetes, compras de coins y comisión).
-- Los datos de coins eran de prueba y se descartan (no se migran saldos ni desbloqueos).

-- ---------------- Fuera las coins ----------------
DROP TABLE "coin_transactions";
DROP FUNCTION "prevent_coin_transaction_mutation"();
DROP TABLE "wallets";
DROP TABLE "coin_purchases";
DROP TABLE "coin_packages";
DROP TYPE "CoinPurchaseStatus";
DROP TYPE "CoinTransactionType";

-- Los desbloqueos pagados con coins no tienen pedido: se descartan.
DELETE FROM "unlocks";

-- ---------------- Pedidos ----------------
CREATE TYPE "OrderStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'REFUNDED');

CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_payment_id" TEXT,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING',
    "subtotal_cents" INTEGER NOT NULL,
    "discount_percent" INTEGER NOT NULL DEFAULT 0,
    "discount_cents" INTEGER NOT NULL DEFAULT 0,
    "total_cents" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "paid_at" TIMESTAMP(3),
    "refunded_at" TIMESTAMP(3),
    "refunded_cents" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "order_items" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "image_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "price_cents" INTEGER NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "orders_provider_payment_id_key" ON "orders"("provider_payment_id");
CREATE INDEX "orders_user_id_created_at_idx" ON "orders"("user_id", "created_at" DESC);
CREATE INDEX "orders_status_created_at_idx" ON "orders"("status", "created_at" DESC);
CREATE INDEX "order_items_image_id_idx" ON "order_items"("image_id");
CREATE UNIQUE INDEX "order_items_order_id_image_id_key" ON "order_items"("order_id", "image_id");

ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Montos enteros y coherentes: total = subtotal - descuento.
ALTER TABLE "orders" ADD CONSTRAINT "orders_amounts_chk" CHECK (
  "subtotal_cents" > 0 AND "discount_cents" >= 0 AND "discount_cents" < "subtotal_cents"
  AND "total_cents" = "subtotal_cents" - "discount_cents"
  AND "discount_percent" BETWEEN 0 AND 100
);
ALTER TABLE "orders" ADD CONSTRAINT "orders_currency_chk" CHECK ("currency" ~ '^[A-Z]{3}$');
-- Un pedido pagado (o devuelto después de pagarse) siempre tiene id del pago y fecha.
ALTER TABLE "orders" ADD CONSTRAINT "orders_paid_has_reference_chk" CHECK (
  "status" NOT IN ('PAID', 'REFUNDED') OR ("provider_payment_id" IS NOT NULL AND "paid_at" IS NOT NULL)
);
ALTER TABLE "orders" ADD CONSTRAINT "orders_refunded_has_date_chk" CHECK (
  "status" <> 'REFUNDED' OR "refunded_at" IS NOT NULL
);
ALTER TABLE "orders" ADD CONSTRAINT "orders_refunded_cents_chk"
  CHECK ("refunded_cents" >= 0 AND "refunded_cents" <= "total_cents");
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_price_positive_chk" CHECK ("price_cents" > 0);

-- ---------------- Desbloqueos en pesos ----------------
ALTER TABLE "unlocks" DROP CONSTRAINT "unlocks_price_positive_chk";
ALTER TABLE "unlocks" DROP CONSTRAINT "unlocks_fee_range_chk";
ALTER TABLE "unlocks" DROP COLUMN "fee_coins",
DROP COLUMN "price_coins",
ADD COLUMN     "currency" CHAR(3) NOT NULL,
ADD COLUMN     "order_id" UUID,
ADD COLUMN     "price_cents" INTEGER NOT NULL;
CREATE INDEX "unlocks_order_id_idx" ON "unlocks"("order_id");
ALTER TABLE "unlocks" ADD CONSTRAINT "unlocks_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "unlocks" ADD CONSTRAINT "unlocks_price_chk" CHECK ("price_cents" >= 0);
ALTER TABLE "unlocks" ADD CONSTRAINT "unlocks_currency_chk" CHECK ("currency" ~ '^[A-Z]{3}$');

-- ---------------- Precios: por evento, con precio propio opcional por foto ----------------
ALTER TABLE "albums" ADD COLUMN "price_cents" INTEGER;
ALTER TABLE "albums" ADD CONSTRAINT "albums_price_positive_chk"
  CHECK ("price_cents" IS NULL OR "price_cents" > 0);

ALTER TABLE "images" DROP CONSTRAINT "images_price_matches_paid_chk";
ALTER TABLE "images" ADD COLUMN "price_cents" INTEGER;
-- Datos de prueba: 1 coin pasa a ser 1 peso para que las fotos sigan teniendo precio.
UPDATE "images" SET "price_cents" = "price_coins" * 100 WHERE "is_paid" AND "price_coins" IS NOT NULL;
ALTER TABLE "images" DROP COLUMN "price_coins";
-- Solo una foto de pago puede tener precio propio (si no tiene, usa el de su evento).
ALTER TABLE "images" ADD CONSTRAINT "images_price_only_paid_chk"
  CHECK ("price_cents" IS NULL OR ("is_paid" AND "price_cents" > 0));

-- ---------------- Ajustes y fotos de la web ----------------
CREATE TABLE "site_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "discount_tiers" JSONB NOT NULL DEFAULT '[]',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "site_settings_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_single_row_chk" CHECK ("id" = 1);
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_tiers_array_chk"
  CHECK (jsonb_typeof("discount_tiers") = 'array');

CREATE TABLE "site_images" (
    "id" UUID NOT NULL,
    "slot" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "alt" TEXT NOT NULL DEFAULT '',
    "label" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "width" INTEGER,
    "height" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "site_images_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "site_images_storage_key_key" ON "site_images"("storage_key");
CREATE INDEX "site_images_slot_sort_order_idx" ON "site_images"("slot", "sort_order");
ALTER TABLE "site_images" ADD CONSTRAINT "site_images_slot_chk"
  CHECK ("slot" IN ('wall', 'coverage', 'sport', 'auth'));
ALTER TABLE "site_images" ADD CONSTRAINT "site_images_sort_order_chk" CHECK ("sort_order" >= 0);
