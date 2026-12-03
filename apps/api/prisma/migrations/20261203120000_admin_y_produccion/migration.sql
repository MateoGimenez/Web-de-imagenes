-- AlterTable
ALTER TABLE "coin_transactions" ADD COLUMN     "idempotency_key" UUID;

-- CreateTable
CREATE TABLE "admin_actions" (
    "id" UUID NOT NULL,
    "admin_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" UUID NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_limit_hits" (
    "key" TEXT NOT NULL,
    "hits" INTEGER NOT NULL,
    "reset_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "rate_limit_hits_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "admin_actions_target_type_target_id_idx" ON "admin_actions"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "admin_actions_created_at_idx" ON "admin_actions"("created_at" DESC);

-- CreateIndex
CREATE INDEX "rate_limit_hits_reset_at_idx" ON "rate_limit_hits"("reset_at");

-- CreateIndex
CREATE UNIQUE INDEX "coin_transactions_idempotency_key_key" ON "coin_transactions"("idempotency_key");

-- AddForeignKey
ALTER TABLE "admin_actions" ADD CONSTRAINT "admin_actions_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- =====================================================================
-- Reglas que Prisma no sabe expresar.
-- =====================================================================

-- La clave de idempotencia solo se usa en los ajustes manuales del admin.
ALTER TABLE "coin_transactions" ADD CONSTRAINT "coin_transactions_idempotency_only_adjustment_chk"
  CHECK ("idempotency_key" IS NULL OR "type" = 'ADJUSTMENT');

-- Registro del admin: de solo agregar (igual que el libro contable).
CREATE FUNCTION "prevent_admin_action_mutation"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'admin_actions es de solo agregar: % no está permitido', TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER "admin_actions_no_update_delete"
  BEFORE UPDATE OR DELETE ON "admin_actions"
  FOR EACH ROW EXECUTE FUNCTION "prevent_admin_action_mutation"();

CREATE TRIGGER "admin_actions_no_truncate"
  BEFORE TRUNCATE ON "admin_actions"
  FOR EACH STATEMENT EXECUTE FUNCTION "prevent_admin_action_mutation"();

ALTER TABLE "admin_actions" ADD CONSTRAINT "admin_actions_action_format_chk"
  CHECK ("action" ~ '^[a-z]+\.[a-z_]+$');

-- Contadores del rate limit: nunca negativos.
ALTER TABLE "rate_limit_hits" ADD CONSTRAINT "rate_limit_hits_hits_chk" CHECK ("hits" >= 0);

-- Paquetes: el orden no es negativo.
ALTER TABLE "coin_packages" ADD CONSTRAINT "coin_packages_sort_order_chk" CHECK ("sort_order" >= 0);

-- Denuncias: motivo dentro de la lista conocida y una sola denuncia abierta
-- por usuario y foto (evita que alguien la denuncie 100 veces).
ALTER TABLE "reports" ADD CONSTRAINT "reports_reason_chk"
  CHECK ("reason" IN ('privacy', 'copyright', 'inappropriate', 'other'));
CREATE UNIQUE INDEX "reports_one_open_per_reporter_idx"
  ON "reports" ("reporter_id", "image_id") WHERE "status" = 'OPEN';
-- Una denuncia cerrada tiene fecha y autor de cierre; una abierta, no.
ALTER TABLE "reports" ADD CONSTRAINT "reports_resolution_chk" CHECK (
  ("status" = 'OPEN') = ("resolved_at" IS NULL)
);
