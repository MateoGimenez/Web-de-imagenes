import { randomUUID } from 'node:crypto';
import type {
  ActivateCreatorInput,
  CreatorListQuery,
  CreatorPage,
  CreatorStats,
  PublicCreator,
  UpdateCreatorProfileInput,
} from '@app/shared';
import type { ImagesConfig } from '../../config/app-config.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { conflict, HttpError } from '../../lib/http-error.js';
import type { Logger } from '../../lib/logger.js';
import { isUniqueViolation } from '../../lib/prisma.js';
import type { ObjectStorage } from '../../lib/storage/object-storage.js';
import { AUTH_USER_SELECT, type AuthUser } from '../auth/auth-context.js';
import { processProfileImage } from '../images/image-processing.js';

/** Handles que no se pueden usar porque chocan con rutas o confunden a los usuarios. */
const RESERVED_HANDLES = new Set([
  'admin',
  'administrador',
  'api',
  'app',
  'ayuda',
  'cuenta',
  'login',
  'mis-compras',
  'registro',
  'soporte',
  'staff',
  'www',
]);

export interface CreatorServiceDeps {
  prisma: PrismaClient;
  storage: ObjectStorage;
  logger: Logger;
  config: Pick<ImagesConfig, 'maxImagePixels' | 'previewUrlTtlSeconds'>;
  /** Comisión vigente (solo se informa en el resumen de ventas; no mueve coins). */
  platformFeePercent: number;
}

const PUBLIC_PROFILE_SELECT = {
  handle: true,
  displayName: true,
  bio: true,
  avatarKey: true,
  coverKey: true,
  _count: { select: { images: { where: { status: 'PUBLISHED' } } } },
} as const;

const notFound = () => new HttpError(404, 'NOT_FOUND', 'Creador no encontrado');

export function createCreatorService({
  prisma,
  storage,
  logger,
  config,
  platformFeePercent,
}: CreatorServiceDeps) {
  const sign = (key: string | null) =>
    key
      ? storage.signedUrl(key, config.previewUrlTtlSeconds, { reusable: true })
      : Promise.resolve(null);

  async function toPublic(profile: {
    handle: string;
    displayName: string;
    bio: string | null;
    avatarKey: string | null;
    coverKey: string | null;
    _count: { images: number };
  }): Promise<PublicCreator> {
    const [avatarUrl, coverUrl] = await Promise.all([
      sign(profile.avatarKey),
      sign(profile.coverKey),
    ]);
    return {
      handle: profile.handle,
      displayName: profile.displayName,
      bio: profile.bio,
      avatarUrl,
      coverUrl,
      imageCount: profile._count.images,
    };
  }

  return {
    /**
     * Activa el perfil de creador. El rol pasa a CREATOR (un ADMIN conserva su rol
     * y además tiene perfil). Se hace en una transacción para no dejar estados a medias.
     */
    async activate(user: AuthUser, input: ActivateCreatorInput): Promise<AuthUser> {
      if (user.creatorProfile) {
        throw conflict('ALREADY_CREATOR', 'Ya tenés un perfil de creador');
      }
      if (RESERVED_HANDLES.has(input.handle)) {
        throw conflict('HANDLE_TAKEN', 'Ese nombre de usuario no está disponible');
      }

      try {
        return await prisma.$transaction(async (tx) => {
          await tx.creatorProfile.create({
            data: { userId: user.id, handle: input.handle, displayName: input.displayName },
          });
          return tx.user.update({
            where: { id: user.id },
            data: user.role === 'USER' ? { role: 'CREATOR' } : {},
            select: AUTH_USER_SELECT,
          });
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        // Puede chocar el handle o el user_id (dos pedidos simultáneos del mismo usuario).
        throw conflict('HANDLE_TAKEN', 'Ese nombre de usuario no está disponible');
      }
    },

    /** Perfil público. Solo creadores activos. */
    async getPublic(handle: string): Promise<PublicCreator> {
      const profile = await prisma.creatorProfile.findFirst({
        where: { handle, isActive: true },
        select: PUBLIC_PROFILE_SELECT,
      });
      if (!profile) throw notFound();
      return toPublic(profile);
    },

    /**
     * Listado público para el inicio: creadores activos con al menos una foto publicada,
     * los más nuevos primero. Solo lectura.
     */
    async listPublic({ cursor, limit }: CreatorListQuery): Promise<CreatorPage> {
      const rows = await prisma.creatorProfile.findMany({
        where: { isActive: true, images: { some: { status: 'PUBLISHED' } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        ...(cursor && { cursor: { id: cursor }, skip: 1 }),
        select: { id: true, ...PUBLIC_PROFILE_SELECT },
      });
      const page = rows.slice(0, limit);
      return {
        items: await Promise.all(page.map(toPublic)),
        nextCursor: rows.length > limit ? (page.at(-1)?.id ?? null) : null,
      };
    },

    /**
     * Resumen de ventas a partir de los desbloqueos (precio y comisión guardados en cada venta).
     * Solo lectura: no toca saldos.
     */
    async stats(creatorId: string): Promise<CreatorStats> {
      const totals = await prisma.unlock.aggregate({
        where: { image: { creatorId } },
        _count: { _all: true },
        _sum: { priceCoins: true, feeCoins: true },
      });
      const grossCoins = totals._sum.priceCoins ?? 0;
      const feeCoins = totals._sum.feeCoins ?? 0;
      return {
        salesCount: totals._count._all,
        grossCoins,
        feeCoins,
        netCoins: grossCoins - feeCoins,
        feePercent: platformFeePercent,
      };
    },

    async updateProfile(creatorId: string, input: UpdateCreatorProfileInput): Promise<void> {
      await prisma.creatorProfile.update({
        where: { id: creatorId },
        data: {
          ...(input.displayName !== undefined && { displayName: input.displayName }),
          ...(input.bio !== undefined && { bio: input.bio === '' ? null : input.bio }),
        },
      });
    },

    /** Reemplaza el avatar o la portada: procesa, sube la nueva y borra la anterior. */
    async setProfileImage(creatorId: string, kind: 'avatar' | 'cover', file: Buffer) {
      const body = await processProfileImage(file, kind, config.maxImagePixels);
      const key = `${kind}s/${creatorId}/${randomUUID()}.webp`;
      await storage.put(key, body, 'image/webp');

      const field = kind === 'avatar' ? 'avatarKey' : 'coverKey';
      const previous = await prisma.creatorProfile.findUniqueOrThrow({
        where: { id: creatorId },
        select: { avatarKey: true, coverKey: true },
      });
      await prisma.creatorProfile.update({ where: { id: creatorId }, data: { [field]: key } });

      const oldKey = previous[field];
      if (oldKey) {
        await storage.delete([oldKey]).catch((error: unknown) => {
          logger.error({ err: error, key: oldKey }, 'No se pudo borrar la imagen de perfil vieja');
        });
      }
    },
  };
}

export type CreatorService = ReturnType<typeof createCreatorService>;
