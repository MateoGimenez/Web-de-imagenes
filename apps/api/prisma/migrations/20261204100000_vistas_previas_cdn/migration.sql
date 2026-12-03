-- true = la miniatura y la vista previa PROTEGIDAS de esta foto también están copiadas en el
-- bucket público del CDN (opcional). El original y la miniatura limpia nunca se copian.
ALTER TABLE "images" ADD COLUMN "cdn_previews" BOOLEAN NOT NULL DEFAULT false;

-- Solo las fotos de pago tienen vistas previas protegidas (con marca de agua o desenfoque).
ALTER TABLE "images"
  ADD CONSTRAINT "images_cdn_previews_only_paid" CHECK (NOT "cdn_previews" OR "is_paid");

