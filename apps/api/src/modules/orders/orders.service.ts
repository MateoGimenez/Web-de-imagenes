import {
  type CreateOrderResponse,
  type Order,
  type OrderListQuery,
  type OrderPage,
  quoteCart,
  type SimulatePaymentInput,
} from '@app/shared';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { conflict, HttpError } from '../../lib/http-error.js';
import type { Logger } from '../../lib/logger.js';
import type { AuthUser } from '../auth/auth-context.js';
import { resolveAccess } from '../images/image-access.js';
import { type PreviewUrlSource, thumbUrlFor } from '../images/image-mapper.js';
import { effectivePrice, PRICE_SELECT } from '../images/pricing.js';
import { mockPaymentPayload } from '../payments/mock-provider.js';
import { PaymentProviderError } from '../payments/payment-provider.js';
import { isMockProvider, type PaymentsService } from '../payments/payments.service.js';
import type { SiteService } from '../site/site.service.js';

export interface OrdersServiceDeps {
  prisma: PrismaClient;
  payments: PaymentsService;
  site: Pick<SiteService, 'discountTiers'>;
  logger: Logger;
  urls: PreviewUrlSource;
  /** URL pública de la web: a dónde vuelve el usuario después de pagar. */
  appUrl: string;
  /** Moneda de los precios (SITE_CURRENCY). */
  currency: string;
}

const ORDER_SELECT = {
  id: true,
  userId: true,
  status: true,
  subtotalCents: true,
  discountPercent: true,
  discountCents: true,
  totalCents: true,
  currency: true,
  createdAt: true,
  paidAt: true,
  items: {
    orderBy: { id: 'asc' },
    select: { imageId: true, title: true, priceCents: true },
  },
} as const satisfies Prisma.OrderSelect;

type OrderRow = Prisma.OrderGetPayload<{ select: typeof ORDER_SELECT }>;

/** Lo que hace falta de cada foto para mostrarla en un pedido. */
/** Slug del evento solo si se puede abrir (visible y de un fotógrafo activo): si no, sería un 404. */
function publicAlbumSlug(
  album: { slug: string; isVisible: boolean; creator: { isActive: boolean } } | null | undefined,
): string | null {
  return album?.isVisible && album.creator.isActive ? album.slug : null;
}

const ITEM_IMAGE_SELECT = {
  id: true,
  creatorId: true,
  status: true,
  isPaid: true,
  thumbKey: true,
  previewKey: true,
  cleanThumbKey: true,
  cdnPreviews: true,
  album: { select: { slug: true, isVisible: true, creator: { select: { isActive: true } } } },
} as const satisfies Prisma.ImageSelect;

const orderNotFound = () => new HttpError(404, 'NOT_FOUND', 'Pedido no encontrado');

const photos = (count: number) => (count === 1 ? '1 foto' : `${String(count)} fotos`);

/**
 * Pedidos: el carrito que se manda a pagar. La API recalcula todo (precios efectivos y
 * descuentos vigentes): nunca confía en lo que dice la web. Crear un pedido NO entrega nada;
 * las fotos llegan con el aviso de pago aprobado (PaymentsService).
 */
export function createOrdersService({
  prisma,
  payments,
  site,
  logger,
  urls,
  appUrl,
  currency,
}: OrdersServiceDeps) {
  /** Arma los pedidos con la miniatura (limpia si ya es tuya) y el evento de cada foto. */
  async function toOrders(viewer: AuthUser, rows: OrderRow[]): Promise<Order[]> {
    const imageIds = [...new Set(rows.flatMap((row) => row.items.map((item) => item.imageId)))];
    const [images, unlocks] = await Promise.all([
      prisma.image.findMany({ where: { id: { in: imageIds } }, select: ITEM_IMAGE_SELECT }),
      prisma.unlock.findMany({
        where: { userId: viewer.id, imageId: { in: imageIds } },
        select: { imageId: true },
      }),
    ]);
    const byId = new Map(images.map((image) => [image.id, image]));
    const owned = new Set(unlocks.map((unlock) => unlock.imageId));

    async function thumb(imageId: string): Promise<string | null> {
      const image = byId.get(imageId);
      // Retiradas por moderación o borradas: el comprobante queda, sin miniatura.
      if (!image || image.status === 'REMOVED' || image.status === 'PROCESSING') return null;
      return thumbUrlFor(image, resolveAccess(image, viewer, owned.has(imageId)), urls);
    }

    return Promise.all(
      rows.map(async (row) => ({
        id: row.id,
        status: row.status,
        items: await Promise.all(
          row.items.map(async (item) => ({
            imageId: item.imageId,
            title: item.title,
            thumbUrl: await thumb(item.imageId),
            priceCents: item.priceCents,
            albumSlug: publicAlbumSlug(byId.get(item.imageId)?.album),
          })),
        ),
        subtotalCents: row.subtotalCents,
        discountPercent: row.discountPercent,
        discountCents: row.discountCents,
        totalCents: row.totalCents,
        currency: row.currency,
        createdAt: row.createdAt.toISOString(),
        paidAt: row.paidAt?.toISOString() ?? null,
      })),
    );
  }

  async function findOwn(viewer: AuthUser, orderId: string): Promise<OrderRow> {
    const row = await prisma.order.findFirst({
      where: { id: orderId, userId: viewer.id },
      select: ORDER_SELECT,
    });
    if (!row) throw orderNotFound();
    return row;
  }

  async function getOrder(viewer: AuthUser, orderId: string): Promise<Order> {
    const [order] = await toOrders(viewer, [await findOwn(viewer, orderId)]);
    if (!order) throw orderNotFound();
    return order;
  }

  return {
    /**
     * Crea el pedido (PENDING, con precios y descuento congelados) y pide el cobro a la
     * pasarela. Las fotos que no corresponde cobrar (ya compradas, gratis, propias, sin precio,
     * ocultas o retiradas) se saltean y vuelven en `skipped`.
     */
    async create(viewer: AuthUser, imageIds: readonly string[]): Promise<CreateOrderResponse> {
      const ids = [...new Set(imageIds)];
      const images = await prisma.image.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          title: true,
          creatorId: true,
          status: true,
          creator: { select: { isActive: true } },
          unlocks: { where: { userId: viewer.id }, select: { id: true } },
          ...PRICE_SELECT,
        },
      });
      const byId = new Map(images.map((image) => [image.id, image]));

      const billable: { imageId: string; title: string; priceCents: number }[] = [];
      const skipped: string[] = [];
      for (const id of ids) {
        const image = byId.get(id);
        const price = image ? effectivePrice(image) : null;
        const sellable =
          image?.status === 'PUBLISHED' &&
          image.creator.isActive &&
          image.unlocks.length === 0 &&
          viewer.creatorProfile?.id !== image.creatorId &&
          price !== null;
        if (sellable) billable.push({ imageId: id, title: image.title, priceCents: price });
        else skipped.push(id);
      }
      if (billable.length === 0) {
        throw conflict(
          'NOTHING_TO_PAY',
          'No hay fotos para pagar: ya son tuyas, son gratis o ya no están a la venta',
        );
      }

      const quote = quoteCart(
        billable.map((item) => item.priceCents),
        await site.discountTiers(),
      );
      const row = await prisma.order.create({
        data: {
          userId: viewer.id,
          provider: payments.providerName,
          subtotalCents: quote.subtotalCents,
          discountPercent: quote.discountPercent,
          discountCents: quote.discountCents,
          totalCents: quote.totalCents,
          currency,
          items: { create: billable },
        },
        select: ORDER_SELECT,
      });

      try {
        const session = await payments.provider.createCheckout({
          orderId: row.id,
          description:
            quote.discountPercent > 0
              ? `${photos(billable.length)} (${String(quote.discountPercent)} % de descuento)`
              : photos(billable.length),
          items: billable.map((item) => ({
            id: item.imageId,
            title: item.title,
            priceCents: item.priceCents,
          })),
          totalCents: quote.totalCents,
          currency,
          payerEmail: viewer.email,
          returnUrl: `${appUrl}/pagos/resultado/${row.id}`,
          cancelUrl: `${appUrl}/cuenta?seccion=compras`,
        });
        const [order] = await toOrders(viewer, [row]);
        if (!order) throw orderNotFound();
        return { order, checkoutUrl: session.checkoutUrl, skipped };
      } catch (error) {
        await prisma.order.update({ where: { id: row.id }, data: { status: 'FAILED' } });
        if (!(error instanceof PaymentProviderError)) throw error;
        logger.error({ err: error, orderId: row.id }, 'La pasarela no creó el cobro');
        throw new HttpError(
          502,
          'PAYMENT_PROVIDER_ERROR',
          'No pudimos conectar con Mercado Pago. Probá de nuevo en unos minutos.',
        );
      }
    },

    /** Historial de compras del usuario, el más nuevo primero. */
    async list(viewer: AuthUser, { cursor, limit }: OrderListQuery): Promise<OrderPage> {
      const rows = await prisma.order.findMany({
        where: { userId: viewer.id },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        ...(cursor && { cursor: { id: cursor }, skip: 1 }),
        select: ORDER_SELECT,
      });
      const page = rows.slice(0, limit);
      return {
        items: await toOrders(viewer, page),
        nextCursor: rows.length > limit ? (page.at(-1)?.id ?? null) : null,
      };
    },

    get: getOrder,

    supportsSimulation: isMockProvider(payments.provider),

    /**
     * Solo pasarela de prueba: el usuario "paga" en /pagos/prueba/:id. Se arma un webhook
     * firmado como lo haría la pasarela y pasa por el mismo camino que uno real.
     */
    async simulatePayment(
      viewer: AuthUser,
      orderId: string,
      { outcome }: SimulatePaymentInput,
    ): Promise<Order> {
      const provider = payments.provider;
      if (!isMockProvider(provider)) throw new HttpError(404, 'NOT_FOUND', 'Recurso no encontrado');
      const order = await findOwn(viewer, orderId);
      if (order.status !== 'PENDING') {
        throw conflict('ORDER_NOT_PENDING', 'Este pedido ya fue procesado');
      }
      await payments.handleWebhook(provider.buildWebhook(mockPaymentPayload(order, outcome)));
      return getOrder(viewer, orderId);
    },
  };
}

export type OrdersService = ReturnType<typeof createOrdersService>;
