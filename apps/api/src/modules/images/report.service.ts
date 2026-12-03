import type { CreateReportInput } from '@app/shared';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { badRequest, conflict, HttpError } from '../../lib/http-error.js';
import { isUniqueViolation } from '../../lib/prisma.js';
import type { AuthUser } from '../auth/auth-context.js';
import { canSeeImage, resolveAccess } from './image-access.js';

const notFound = () => new HttpError(404, 'NOT_FOUND', 'Imagen no encontrada');

/** Denuncias de fotos (por privacidad, derechos de autor, contenido inapropiado…). */
export function createReportService({ prisma }: { prisma: PrismaClient }) {
  return {
    async create(viewer: AuthUser, imageId: string, input: CreateReportInput): Promise<void> {
      const image = await prisma.image.findFirst({
        where: { id: imageId, creator: { isActive: true } },
        select: {
          id: true,
          creatorId: true,
          isPaid: true,
          status: true,
          unlocks: { where: { userId: viewer.id }, select: { id: true } },
        },
      });
      if (!image) throw notFound();
      const access = resolveAccess(image, viewer, image.unlocks.length > 0);
      // Solo se denuncia lo que se puede ver.
      if (!canSeeImage(image, access)) throw notFound();
      if (access === 'owner') throw badRequest('OWN_IMAGE', 'No podés denunciar tu propia foto');

      try {
        await prisma.report.create({
          data: {
            imageId,
            reporterId: viewer.id,
            reason: input.reason,
            details: input.details ?? null,
          },
        });
      } catch (error) {
        // Índice único parcial: una sola denuncia abierta por usuario y foto.
        if (isUniqueViolation(error)) {
          throw conflict('ALREADY_REPORTED', 'Ya denunciaste esta foto. La estamos revisando.');
        }
        throw error;
      }
    },
  };
}

export type ReportService = ReturnType<typeof createReportService>;
