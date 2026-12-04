import type { ImageStatus, UnlockBatchResponse, UnlockResponse } from '@app/shared';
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

/** En el carrito, estas fotos se saltean (sin cobrar) en vez de cancelar la compra. */
const SKIPPABLE = new Set(['NOT_FOUND', 'IMAGE_IS_FREE', 'CANNOT_UNLOCK_OWN']);

const insufficient = (missing: number, photos: number) =>
  new HttpError(
    402,
    'INSUFFICIENT_COINS',
    `Te faltan ${String(missing)} coins para desbloquear ${photos === 1 ? 'la foto' : `las ${String(photos)} fotos`}`,
  );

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

  /**
   * Carrito: desbloquea varias fotos en UNA transacción. Si el saldo no alcanza para todas no se
   * cobra ninguna (402 con lo que falta). Las que ya eran tuyas no se cobran; las gratis, propias o
   * retiradas se saltean. Cada foto pasa por el mismo camino que el desbloqueo individual.
   */
  async function unlockManyInTransaction(
    tx: Tx,
    viewer: AuthUser,
    imageIds: readonly string[],
  ): Promise<UnlockBatchResponse> {
    const ids = [...new Set(imageIds)];

    // Cuánto costaría el carrito: así, si no alcanza, el mensaje dice cuánto falta en total.
    const [owed, wallet] = await Promise.all([
      tx.image.findMany({
        where: {
          id: { in: ids },
          isPaid: true,
          priceCoins: { not: null },
          creator: { userId: { not: viewer.id } },
          unlocks: { none: { userId: viewer.id } },
        },
        select: { priceCoins: true },
      }),
      tx.wallet.findUnique({ where: { userId: viewer.id }, select: { balanceCoins: true } }),
    ]);
    const total = owed.reduce((sum, image) => sum + (image.priceCoins ?? 0), 0);
    const balance = wallet?.balanceCoins ?? 0;
    if (balance < total) throw insufficient(total - balance, owed.length);

    const result: UnlockBatchResponse = {
      unlocked: [],
      alreadyUnlocked: [],
      skipped: [],
      chargedCoins: 0,
      balanceCoins: balance,
    };
    for (const imageId of ids) {
      try {
        const one = await unlockInTransaction(tx, viewer, imageId);
        (one.alreadyUnlocked ? result.alreadyUnlocked : result.unlocked).push(imageId);
        result.chargedCoins += one.chargedCoins;
        result.balanceCoins = one.balanceCoins;
      } catch (error) {
        // Estos errores saltan antes de escribir nada: la transacción sigue sana.
        if (error instanceof HttpError && SKIPPABLE.has(error.code)) {
          result.skipped.push(imageId);
          continue;
        }
        // Otro pedido gastó coins en el medio: no se cobra nada.
        if (error instanceof HttpError && error.code === 'INSUFFICIENT_COINS') {
          throw insufficient(1, owed.length);
        }
        throw error;
      }
    }
    return result;
  }

  function alreadyUnlocked(imageId: string, balanceCoins: number): UnlockResult {
    return { imageId, chargedCoins: 0, balanceCoins, alreadyUnlocked: true, created: false };
  }

  return {
    async unlockMany(viewer: AuthUser, imageIds: readonly string[]): Promise<UnlockBatchResponse> {
      try {
        return await prisma.$transaction((tx) => unlockManyInTransaction(tx, viewer, imageIds), {
          maxWait: 5_000,
          timeout: 20_000,
        });
      } catch (error) {
        // Dos pedidos del mismo carrito a la vez: el UNIQUE frena el segundo, que no cobra nada.
        if (!isUniqueViolation(error)) throw error;
        throw new HttpError(
          409,
          'CONFLICT',
          'Ya se está procesando esta compra. Revisá "Mis fotos".',
        );
      }
    },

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
