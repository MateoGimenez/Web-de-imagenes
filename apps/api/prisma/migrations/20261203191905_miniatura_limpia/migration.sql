-- Miniatura sin marca de agua para las imágenes de pago (solo para el creador y quien la desbloqueó).
ALTER TABLE "images" ADD COLUMN "clean_thumb_key" TEXT;

-- Solo tiene sentido en imágenes de pago: en las gratis la miniatura pública ya está limpia.
ALTER TABLE "images"
  ADD CONSTRAINT "images_clean_thumb_only_paid" CHECK ("clean_thumb_key" IS NULL OR "is_paid");
