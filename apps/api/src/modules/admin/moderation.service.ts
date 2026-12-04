import type {
  AdminImage,
  AdminImagePage,
  AdminImageQuery,
  AdminReport,
  AdminReportPage,
  AdminReportQuery,
  ModerateImageInput,
  ReportReason,
  ResolveReportInput,
  SetCreatorActiveInput,
  SignedUrlResponse,
} from '@app/shared';
import type { ImagesConfig } from '../../config/app-config.js';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { conflict, HttpError } from '../../lib/http-error.js';
import type { Logger } from '../../lib/logger.js';
import type { ObjectStorage } from '../../lib/storage/object-storage.js';
import type { AuthUser } from '../auth/auth-context.js';
import type { PreviewCdnService } from '../images/preview-cdn.service.js';
import type { Tx } from '../../lib/prisma.js';
import { effectivePrice } from '../images/pricing.js';
import { recordAction } from './admin-actions.js';

const notFound = (what = 'Imagen') => new HttpError(404, 'NOT_FOUND', `${what} no encontrada`);

export interface ModerationServiceDeps {
  prisma: PrismaClient;
  storage: ObjectStorage;
  logger: Logger;
  config: Pick<ImagesConfig, 'originalUrlTtlSeconds' | 'previewUrlTtlSeconds'>;
  /** Al retirar fotos o suspender creadores, sus vistas previas salen del CDN. */
  previewCdn: Pick<PreviewCdnService, 'syncQuietly' | 'syncCreator'>;
}

/** Moderación: retirar y restaurar fotos, denuncias y suspensión de fotógrafos. */
export function createModerationService({
  prisma,
  storage,
  logger,
  config,
  previewCdn,
}: ModerationServiceDeps) {
  const thumb = (key: string | null) =>
    key
      ? storage.signedUrl(key, config.previewUrlTtlSeconds, { reusable: true })
      : Promise.resolve(null);

  /**
   * Retira una foto: deja de verse para todos (también para quien la compró) y cierra sus
   * denuncias abiertas. Va dentro de la transacción de quien llama.
   */
  async function removeImage(tx: Tx, admin: AuthUser, imageId: string, note: string) {
    const { count } = await tx.image.updateMany({
      where: { id: imageId, status: { not: 'REMOVED' } },
      data: { status: 'REMOVED' },
    });
    if (count === 0) {
      const exists = await tx.image.findUnique({ where: { id: imageId }, select: { id: true } });
      if (!exists) throw notFound();
      throw conflict('ALREADY_REMOVED', 'La foto ya estaba retirada');
    }
    await tx.report.updateMany({
      where: { imageId, status: 'OPEN' },
      data: { status: 'RESOLVED', resolvedAt: new Date(), resolvedById: admin.id },
    });
    await recordAction(tx, {
      adminId: admin.id,
      action: 'image.remove',
      targetType: 'image',
      targetId: imageId,
      note,
    });
  }

  function imageWhere(query: AdminImageQuery): Prisma.ImageWhereInput {
    return {
      ...(query.status && { status: query.status }),
      ...(query.reported && { reports: { some: { status: 'OPEN' } } }),
      ...(query.q && {
        OR: [
          { title: { contains: query.q, mode: 'insensitive' } },
          { creator: { handle: { contains: query.q.toLowerCase() } } },
        ],
      }),
    };
  }

  return {
    async listImages(query: AdminImageQuery): Promise<AdminImagePage> {
      const rows = await prisma.image.findMany({
        where: imageWhere(query),
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit + 1,
        ...(query.cursor && { cursor: { id: query.cursor }, skip: 1 }),
        select: {
          id: true,
          title: true,
          status: true,
          isPaid: true,
          priceCents: true,
          album: { select: { priceCents: true } },
          thumbKey: true,
          createdAt: true,
          creator: { select: { id: true, handle: true, displayName: true, isActive: true } },
          _count: { select: { unlocks: true, reports: { where: { status: 'OPEN' } } } },
        },
      });
      const page = rows.slice(0, query.limit);
      const items: AdminImage[] = await Promise.all(
        page.map(async (row) => ({
          id: row.id,
          title: row.title,
          status: row.status,
          isPaid: row.isPaid,
          priceCents: effectivePrice(row),
          thumbUrl: await thumb(row.thumbKey),
          createdAt: row.createdAt.toISOString(),
          creator: row.creator,
          unlockCount: row._count.unlocks,
          openReports: row._count.reports,
        })),
      );
      return { items, nextCursor: rows.length > query.limit ? (page.at(-1)?.id ?? null) : null };
    },

    async moderateImage(admin: AuthUser, imageId: string, input: ModerateImageInput) {
      await prisma.$transaction(async (tx) => {
        if (input.action === 'remove') {
          await removeImage(tx, admin, imageId, input.note);
          return;
        }
        // Restaurar la deja OCULTA: el fotógrafo decide si la vuelve a publicar.
        const { count } = await tx.image.updateMany({
          where: { id: imageId, status: 'REMOVED' },
          data: { status: 'HIDDEN' },
        });
        if (count === 0) throw conflict('NOT_REMOVED', 'La foto no está retirada');
        await recordAction(tx, {
          adminId: admin.id,
          action: 'image.restore',
          targetType: 'image',
          targetId: imageId,
          note: input.note,
        });
      });
      await previewCdn.syncQuietly(imageId);
      logger.info({ adminId: admin.id, imageId, action: input.action }, 'Moderación de imagen');
    },

    /**
     * Original de cualquier foto (aunque esté retirada o sea paga), para moderar.
     * Cada consulta queda anotada en el registro.
     */
    async originalUrl(admin: AuthUser, imageId: string): Promise<SignedUrlResponse> {
      const image = await prisma.image.findUnique({
        where: { id: imageId },
        select: { id: true, originalKey: true },
      });
      if (!image) throw notFound();
      await prisma.$transaction((tx) =>
        recordAction(tx, {
          adminId: admin.id,
          action: 'image.view_original',
          targetType: 'image',
          targetId: image.id,
        }),
      );
      const ttl = config.originalUrlTtlSeconds;
      return {
        url: await storage.signedUrl(image.originalKey, ttl),
        expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
      };
    },

    async listReports(query: AdminReportQuery): Promise<AdminReportPage> {
      const rows = await prisma.report.findMany({
        where: { status: query.status },
        orderBy: [{ createdAt: query.status === 'OPEN' ? 'asc' : 'desc' }, { id: 'asc' }],
        take: query.limit + 1,
        ...(query.cursor && { cursor: { id: query.cursor }, skip: 1 }),
        select: {
          id: true,
          reason: true,
          details: true,
          status: true,
          createdAt: true,
          resolvedAt: true,
          reporter: { select: { email: true } },
          image: {
            select: {
              id: true,
              title: true,
              status: true,
              thumbKey: true,
              creator: { select: { handle: true } },
            },
          },
        },
      });
      const page = rows.slice(0, query.limit);
      const items: AdminReport[] = await Promise.all(
        page.map(async (row) => ({
          id: row.id,
          reason: row.reason as ReportReason, // CHECK en la base: solo valores conocidos
          details: row.details,
          status: row.status,
          createdAt: row.createdAt.toISOString(),
          resolvedAt: row.resolvedAt?.toISOString() ?? null,
          reporterEmail: row.reporter?.email ?? null,
          image: {
            id: row.image.id,
            title: row.image.title,
            status: row.image.status,
            thumbUrl: await thumb(row.image.thumbKey),
            creatorHandle: row.image.creator.handle,
          },
        })),
      );
      return { items, nextCursor: rows.length > query.limit ? (page.at(-1)?.id ?? null) : null };
    },

    async resolveReport(admin: AuthUser, reportId: string, input: ResolveReportInput) {
      const removedImageId = await prisma.$transaction(async (tx): Promise<string | null> => {
        const rows = await tx.$queryRaw<{ imageId: string; status: string }[]>`
          SELECT image_id AS "imageId", status::text AS status
          FROM reports WHERE id = ${reportId}::uuid FOR UPDATE`;
        const report = rows[0];
        if (!report) throw notFound('Denuncia');
        if (report.status !== 'OPEN')
          throw conflict('REPORT_CLOSED', 'La denuncia ya estaba cerrada');

        if (input.resolution === 'remove_image') {
          // Retirar la foto cierra esta denuncia y todas las abiertas de la misma foto.
          await removeImage(tx, admin, report.imageId, input.note);
          await recordAction(tx, {
            adminId: admin.id,
            action: 'report.resolve',
            targetType: 'report',
            targetId: reportId,
            note: input.note,
          });
          return report.imageId;
        }
        await tx.report.update({
          where: { id: reportId },
          data: { status: 'DISMISSED', resolvedAt: new Date(), resolvedById: admin.id },
        });
        await recordAction(tx, {
          adminId: admin.id,
          action: 'report.dismiss',
          targetType: 'report',
          targetId: reportId,
          note: input.note,
        });
        return null;
      });
      if (removedImageId) await previewCdn.syncQuietly(removedImageId);
    },

    /**
     * Suspende o reactiva un perfil de fotógrafo. Suspendido: su perfil y sus fotos dejan de
     * verse, no puede subir ni vender (requireCreator y el desbloqueo exigen perfil activo).
     */
    async setCreatorActive(admin: AuthUser, creatorId: string, input: SetCreatorActiveInput) {
      await prisma.$transaction(async (tx) => {
        const { count } = await tx.creatorProfile.updateMany({
          where: { id: creatorId, isActive: !input.isActive },
          data: { isActive: input.isActive },
        });
        if (count === 0) {
          const exists = await tx.creatorProfile.findUnique({
            where: { id: creatorId },
            select: { id: true },
          });
          if (!exists) throw notFound('Fotógrafo');
          throw conflict(
            'NO_CHANGE',
            input.isActive ? 'El perfil ya estaba activo' : 'El perfil ya estaba suspendido',
          );
        }
        await recordAction(tx, {
          adminId: admin.id,
          action: input.isActive ? 'creator.reactivate' : 'creator.suspend',
          targetType: 'creator',
          targetId: creatorId,
          note: input.note,
        });
      });
      logger.info({ adminId: admin.id, creatorId, isActive: input.isActive }, 'Estado de creador');
      await previewCdn.syncCreator(creatorId);
    },
  };
}

export type ModerationService = ReturnType<typeof createModerationService>;
