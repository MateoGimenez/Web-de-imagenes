-- AlterTable
ALTER TABLE "images" ADD COLUMN     "album_id" UUID;

-- CreateTable
CREATE TABLE "albums" (
    "id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "event_date" DATE,
    "cover_image_id" UUID,
    "is_visible" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "albums_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "albums_slug_key" ON "albums"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "albums_cover_image_id_key" ON "albums"("cover_image_id");

-- CreateIndex
CREATE INDEX "albums_creator_id_event_date_idx" ON "albums"("creator_id", "event_date" DESC);

-- CreateIndex
CREATE INDEX "images_album_id_status_created_at_idx" ON "images"("album_id", "status", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "albums" ADD CONSTRAINT "albums_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creator_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "albums" ADD CONSTRAINT "albums_cover_image_id_fkey" FOREIGN KEY ("cover_image_id") REFERENCES "images"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "images" ADD CONSTRAINT "images_album_id_fkey" FOREIGN KEY ("album_id") REFERENCES "albums"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- El slug va en la URL pública (/eventos/:slug): minúsculas, números y guiones.
ALTER TABLE "albums" ADD CONSTRAINT "albums_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length("slug") <= 80);
