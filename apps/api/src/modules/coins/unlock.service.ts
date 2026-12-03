import type { ImageStatus, UnlockResponse } from '@app/shared';
import type { CoinsConfig } from '../../config/app-config.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { badRequest, HttpError } from '../../lib/http-error.js';
import { isUniqueViolation } from '../../lib/prisma.js';
import type { AuthUser } from '../auth/auth-context.js';
import { canSeeImage, resolveAccess } from '../images/image-access.js';
import { splitUnlockPrice } from './fee.js';
import { getLocked, lockWallets, postMovement, type Tx } from './ledger.js';

export interface UnlockServiceDeps {
  prisma: PrismaClient;
  config: CoinsConfig;
}

export interface UnlockResult extends UnlockResponse {
  /** true si este pedido creó el desbloqueo (para responder 201 en vez de 200). */
  created: boolean;
}

interface UnlockTarget {
  id: string;
  creatorId: string;
  creatorUserId: string;
  creatorActive: boolean;
  isPaid: boolean;
  priceCoins: number | null;
  status: ImageStatus;
}

const notFound = () => new HttpError(404, 'NOT_FOUND', 'Imagen no encontrada');

/**
 * Lee la imagen con FOR SHARE: mientras dura el desbloqueo el creador no puede cambiarle
 * el precio (su UPDATE espera), así se cobra exactamente el precio que se validó.
 */
async function lockImage(tx: Tx, imageId: string): Promise<UnlockTarget | undefined> {
  const rows = await tx.$queryRaw<UnlockTarget[]>`
    SELECT i.id,
           i.creator_id   AS "creatorId",
           cp.user_id     AS "creatorUserId",
           cp.is_active   AS "creatorActive",
           i.is_paid      AS "isPaid",
           i.price_coins  AS "priceCoins",
           i.status::text AS status
    FROM images i
    JOIN creator_profiles cp ON cp.id = i.creator_id
    WHERE i.id = ${imageId}::uuid
    FOR SHARE OF i`;
  return rows[0];
}

export function createUnlockService({ prisma, config }: UnlockServiceDeps) {
  /**
   * Todo el desbloqueo es UNA transacción: o pasa todo o no pasa nada.
   * 1. Bloquea la imagen (precio fijo) y las wallets de comprador y creador (FOR UPDATE).
   * 2. Si ya estaba desbloqueada, no cobra (idempotente).
   * 3. Verifica el saldo, debita al comprador, acredita al creador, descuenta la comisión,
   *    registra los movimientos y crea el unlock.
   */
  async function unlockInTransaction(tx: Tx, viewer: AuthUser, imageId: string) {
    const image = await lockImage(tx, imageId);
    if (!image?.creatorActive) throw notFound();

    const baseAccess = resolveAccess(image, viewer, false);
    if (baseAccess === 'owner') {
      throw badRequest('CANNOT_UNLOCK_OWN', 'No podés desbloquear tu propia imagen');
    }

    // Bloquear la wallet del comprador serializa sus pedidos: dos clics seguidos
    // esperan uno al otro y el segundo ve el unlock que creó el primero.
    const wallets = await lockWallets(tx, [viewer.id, image.creatorUserId]);
    const buyer = getLocked(wallets, viewer.id);
    const creator = getLocked(wallets, image.creatorUserId);

    const existing = await tx.unlock.findUnique({
      where: { userId_imageId: { userId: viewer.id, imageId } },
      select: { id: true },
    });
    if (existing) return alreadyUnlocked(imageId, buyer.balanceCoins);

    if (!canSeeImage(image, baseAccess)) throw notFound();
    if (baseAccess === 'free') {
      throw badRequest('IMAGE_IS_FREE', 'Esta imagen es gratis: no hace falta desbloquearla');
    }
    if (image.priceCoins === null) throw new Error(`Imagen paga ${image.id} sin precio`);

    const split = splitUnlockPrice(image.priceCoins, config.platformFeePercent);
    if (buyer.balanceCoins < split.priceCoins) {
      throw new HttpError(
        402,
        'INSUFFICIENT_COINS',
        `Te faltan ${String(split.priceCoins - buyer.balanceCoins)} coins para desbloquear esta imagen`,
      );
    }

    const unlock = await tx.unlock.create({
      data: { userId: viewer.id, imageId, priceCoins: split.priceCoins, feeCoins: split.feeCoins },
      select: { id: true },
    });
    const refs = { imageId, unlockId: unlock.id };
    await postMovement(tx, buyer, { type: 'UNLOCK_SPEND', amount: -split.priceCoins, ...refs });
    // El creador recibe el precio y se le descuenta la comisión: así su historial muestra
    // las dos cosas. Si la comisión es 0 no hay movimiento de comisión.
    await postMovement(tx, creator, { type: 'UNLOCK_EARN', amount: split.priceCoins, ...refs });
    if (split.feeCoins > 0) {
      await postMovement(tx, creator, { type: 'FEE', amount: -split.feeCoins, ...refs });
    }

    const result: UnlockResult = {
      imageId,
      chargedCoins: split.priceCoins,
      balanceCoins: buyer.balanceCoins,
      alreadyUnlocked: false,
      created: true,
    };
    return result;
  }

  function alreadyUnlocked(imageId: string, balanceCoins: number): UnlockResult {
    return { imageId, chargedCoins: 0, balanceCoins, alreadyUnlocked: true, created: false };
  }

  return {
    async unlock(viewer: AuthUser, imageId: string): Promise<UnlockResult> {
      try {
        return await prisma.$transaction((tx) => unlockInTransaction(tx, viewer, imageId), {
          maxWait: 5_000,
          timeout: 10_000,
        });
      } catch (error) {
        // Última barrera: el UNIQUE (user_id, image_id) de la base. Nunca se cobra dos veces.
        if (!isUniqueViolation(error)) throw error;
        const wallet = await prisma.wallet.findUnique({
          where: { userId: viewer.id },
          select: { balanceCoins: true },
        });
        return alreadyUnlocked(imageId, wallet?.balanceCoins ?? 0);
      }
    },
  };
}

export type UnlockService = ReturnType<typeof createUnlockService>;
