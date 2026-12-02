-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'CREATOR', 'ADMIN');

-- CreateEnum
CREATE TYPE "ImageStatus" AS ENUM ('PROCESSING', 'PUBLISHED', 'HIDDEN', 'REMOVED');

-- CreateEnum
CREATE TYPE "CoinTransactionType" AS ENUM ('PURCHASE', 'UNLOCK_SPEND', 'UNLOCK_EARN', 'FEE', 'REFUND', 'ADJUSTMENT', 'PAYOUT');

-- CreateEnum
CREATE TYPE "CoinPurchaseStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "email_verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_profiles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "handle" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "bio" TEXT,
    "avatar_key" TEXT,
    "cover_key" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "images" (
    "id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "original_key" TEXT NOT NULL,
    "preview_key" TEXT,
    "thumb_key" TEXT,
    "mime_type" TEXT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "size_bytes" INTEGER NOT NULL,
    "is_paid" BOOLEAN NOT NULL DEFAULT false,
    "price_coins" INTEGER,
    "status" "ImageStatus" NOT NULL DEFAULT 'PROCESSING',
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallets" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "balance_coins" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wallets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coin_transactions" (
    "id" UUID NOT NULL,
    "wallet_id" UUID NOT NULL,
    "type" "CoinTransactionType" NOT NULL,
    "amount" INTEGER NOT NULL,
    "balance_after" INTEGER NOT NULL,
    "image_id" UUID,
    "unlock_id" UUID,
    "coin_purchase_id" UUID,
    "created_by_id" UUID,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coin_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unlocks" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "image_id" UUID NOT NULL,
    "price_coins" INTEGER NOT NULL,
    "fee_coins" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "unlocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coin_packages" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "coins" INTEGER NOT NULL,
    "price_cents" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "coin_packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coin_purchases" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "package_id" UUID,
    "provider" TEXT NOT NULL,
    "provider_payment_id" TEXT,
    "coins" INTEGER NOT NULL,
    "price_cents" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" "CoinPurchaseStatus" NOT NULL DEFAULT 'PENDING',
    "paid_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "coin_purchases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" UUID NOT NULL,
    "reporter_id" UUID,
    "image_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "details" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "resolved_by_id" UUID,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "creator_profiles_user_id_key" ON "creator_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "creator_profiles_handle_key" ON "creator_profiles"("handle");

-- CreateIndex
CREATE UNIQUE INDEX "images_original_key_key" ON "images"("original_key");

-- CreateIndex
CREATE INDEX "images_creator_id_status_created_at_idx" ON "images"("creator_id", "status", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "wallets_user_id_key" ON "wallets"("user_id");

-- CreateIndex
CREATE INDEX "coin_transactions_wallet_id_created_at_idx" ON "coin_transactions"("wallet_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "unlocks_image_id_idx" ON "unlocks"("image_id");

-- CreateIndex
CREATE UNIQUE INDEX "unlocks_user_id_image_id_key" ON "unlocks"("user_id", "image_id");

-- CreateIndex
CREATE UNIQUE INDEX "coin_purchases_provider_payment_id_key" ON "coin_purchases"("provider_payment_id");

-- CreateIndex
CREATE INDEX "coin_purchases_user_id_created_at_idx" ON "coin_purchases"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "reports_status_created_at_idx" ON "reports"("status", "created_at");

-- AddForeignKey
ALTER TABLE "creator_profiles" ADD CONSTRAINT "creator_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "images" ADD CONSTRAINT "images_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creator_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coin_transactions" ADD CONSTRAINT "coin_transactions_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coin_transactions" ADD CONSTRAINT "coin_transactions_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "images"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coin_transactions" ADD CONSTRAINT "coin_transactions_unlock_id_fkey" FOREIGN KEY ("unlock_id") REFERENCES "unlocks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coin_transactions" ADD CONSTRAINT "coin_transactions_coin_purchase_id_fkey" FOREIGN KEY ("coin_purchase_id") REFERENCES "coin_purchases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coin_transactions" ADD CONSTRAINT "coin_transactions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unlocks" ADD CONSTRAINT "unlocks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unlocks" ADD CONSTRAINT "unlocks_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "images"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coin_purchases" ADD CONSTRAINT "coin_purchases_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coin_purchases" ADD CONSTRAINT "coin_purchases_package_id_fkey" FOREIGN KEY ("package_id") REFERENCES "coin_packages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "images"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- =====================================================================
-- Reglas de integridad que Prisma no puede expresar en schema.prisma.
-- Son la última línea de defensa: aunque haya un bug en la API,
-- la base de datos rechaza estados inválidos.
-- =====================================================================

-- Emails siempre normalizados en minúsculas (evita cuentas duplicadas por mayúsculas).
ALTER TABLE "users" ADD CONSTRAINT "users_email_lowercase_chk" CHECK ("email" = lower("email"));

-- Handle de creador: minúsculas, números, guion y guion bajo (3 a 30 caracteres).
ALTER TABLE "creator_profiles" ADD CONSTRAINT "creator_profiles_handle_format_chk"
  CHECK ("handle" ~ '^[a-z0-9_-]{3,30}$');

-- Imagen gratis => sin precio. Imagen de pago => precio entero > 0.
ALTER TABLE "images" ADD CONSTRAINT "images_price_matches_paid_chk" CHECK (
  ("is_paid" = false AND "price_coins" IS NULL) OR
  ("is_paid" = true AND "price_coins" IS NOT NULL AND "price_coins" > 0)
);
ALTER TABLE "images" ADD CONSTRAINT "images_size_positive_chk" CHECK ("size_bytes" > 0);
ALTER TABLE "images" ADD CONSTRAINT "images_mime_type_chk"
  CHECK ("mime_type" IN ('image/jpeg', 'image/png', 'image/webp'));

-- El saldo de una wallet nunca puede ser negativo.
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_balance_non_negative_chk" CHECK ("balance_coins" >= 0);

-- Movimientos: nunca de 0 coins y el saldo resultante nunca negativo.
ALTER TABLE "coin_transactions" ADD CONSTRAINT "coin_transactions_amount_non_zero_chk" CHECK ("amount" <> 0);
ALTER TABLE "coin_transactions" ADD CONSTRAINT "coin_transactions_balance_after_non_negative_chk"
  CHECK ("balance_after" >= 0);
-- El signo del movimiento tiene que coincidir con su tipo.
ALTER TABLE "coin_transactions" ADD CONSTRAINT "coin_transactions_sign_matches_type_chk" CHECK (
  ("type" IN ('PURCHASE', 'UNLOCK_EARN', 'REFUND') AND "amount" > 0) OR
  ("type" IN ('UNLOCK_SPEND', 'FEE', 'PAYOUT') AND "amount" < 0) OR
  ("type" = 'ADJUSTMENT')
);
-- Un ajuste manual siempre registra qué admin lo hizo y por qué.
ALTER TABLE "coin_transactions" ADD CONSTRAINT "coin_transactions_adjustment_audit_chk" CHECK (
  "type" <> 'ADJUSTMENT' OR ("created_by_id" IS NOT NULL AND "note" IS NOT NULL AND length(trim("note")) > 0)
);

-- Libro contable inmutable: se pueden insertar movimientos, nunca editarlos ni borrarlos.
CREATE FUNCTION "prevent_coin_transaction_mutation"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'coin_transactions es inmutable: % no está permitido', TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER "coin_transactions_no_update_delete"
  BEFORE UPDATE OR DELETE ON "coin_transactions"
  FOR EACH ROW EXECUTE FUNCTION "prevent_coin_transaction_mutation"();

CREATE TRIGGER "coin_transactions_no_truncate"
  BEFORE TRUNCATE ON "coin_transactions"
  FOR EACH STATEMENT EXECUTE FUNCTION "prevent_coin_transaction_mutation"();

-- Desbloqueos: precio > 0 y comisión entre 0 y el precio.
ALTER TABLE "unlocks" ADD CONSTRAINT "unlocks_price_positive_chk" CHECK ("price_coins" > 0);
ALTER TABLE "unlocks" ADD CONSTRAINT "unlocks_fee_range_chk"
  CHECK ("fee_coins" >= 0 AND "fee_coins" <= "price_coins");

-- Paquetes y compras: cantidades enteras positivas y moneda ISO de 3 letras mayúsculas.
ALTER TABLE "coin_packages" ADD CONSTRAINT "coin_packages_coins_positive_chk" CHECK ("coins" > 0);
ALTER TABLE "coin_packages" ADD CONSTRAINT "coin_packages_price_positive_chk" CHECK ("price_cents" > 0);
ALTER TABLE "coin_packages" ADD CONSTRAINT "coin_packages_currency_chk" CHECK ("currency" ~ '^[A-Z]{3}$');
ALTER TABLE "coin_purchases" ADD CONSTRAINT "coin_purchases_coins_positive_chk" CHECK ("coins" > 0);
ALTER TABLE "coin_purchases" ADD CONSTRAINT "coin_purchases_price_positive_chk" CHECK ("price_cents" > 0);
ALTER TABLE "coin_purchases" ADD CONSTRAINT "coin_purchases_currency_chk" CHECK ("currency" ~ '^[A-Z]{3}$');
-- Una compra pagada siempre tiene id del proveedor y fecha de pago.
ALTER TABLE "coin_purchases" ADD CONSTRAINT "coin_purchases_paid_has_reference_chk" CHECK (
  "status" <> 'PAID' OR ("provider_payment_id" IS NOT NULL AND "paid_at" IS NOT NULL)
);
