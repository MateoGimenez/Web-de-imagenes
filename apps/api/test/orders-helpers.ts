import type { CreateOrderResponse, Order } from '@app/shared';
import sharp from 'sharp';
import { expect } from 'vitest';
import type { Agent } from './helpers.js';

interface LoggedIn {
  agent: Agent;
  csrfToken: string;
  email: string;
}

/** JPG chico generado en memoria. */
export function testJpeg(color = { r: 10, g: 90, b: 160 }) {
  return sharp({ create: { width: 400, height: 300, channels: 3, background: color } })
    .jpeg()
    .toBuffer();
}

/**
 * Sube una foto y devuelve su id. Con `priceCents` es de pago con precio propio; con
 * `paid: true` y sin precio, usa el de su evento (`albumId`).
 */
export async function uploadImage(
  creator: LoggedIn,
  priceCents?: number,
  options: { albumId?: string; paid?: boolean } = {},
): Promise<string> {
  const isPaid = options.paid ?? priceCents !== undefined;
  const req = creator.agent
    .post('/api/creator/images')
    .set('X-CSRF-Token', creator.csrfToken)
    .field('title', 'Foto')
    .field('isPaid', String(isPaid));
  if (priceCents !== undefined) void req.field('priceCents', String(priceCents));
  if (options.albumId) void req.field('albumId', options.albumId);
  const res = await req.attach('file', await testJpeg(), 'foto.jpg');
  expect(res.status).toBe(201);
  return (res.body as { image: { id: string } }).image.id;
}

/** Crea un evento (con precio por foto si se pasa) y devuelve su id. */
export async function createAlbum(creator: LoggedIn, priceCents?: number): Promise<string> {
  const res = await creator.agent
    .post('/api/creator/albums')
    .set('X-CSRF-Token', creator.csrfToken)
    .send({ title: `Evento ${String(Date.now())}`, ...(priceCents && { priceCents }) });
  expect(res.status).toBe(201);
  return (res.body as { album: { id: string } }).album.id;
}

export function postOrder(user: LoggedIn, imageIds: string[]) {
  return user.agent.post('/api/orders').set('X-CSRF-Token', user.csrfToken).send({ imageIds });
}

/** Manda el carrito a pagar (crea el pedido PENDING). */
export async function startOrder(user: LoggedIn, imageIds: string[]) {
  const res = await postOrder(user, imageIds);
  expect(res.status).toBe(201);
  return res.body as CreateOrderResponse;
}

export function simulate(user: LoggedIn, orderId: string, outcome: 'approved' | 'rejected') {
  return user.agent
    .post(`/api/orders/${orderId}/simulate`)
    .set('X-CSRF-Token', user.csrfToken)
    .send({ outcome });
}

/** Compra fotos con la pasarela de prueba (pasa por el webhook firmado, como uno real). */
export async function buyPhotos(user: LoggedIn, imageIds: string[]): Promise<Order> {
  const { order } = await startOrder(user, imageIds);
  const res = await simulate(user, order.id, 'approved');
  expect(res.status).toBe(200);
  const paid = (res.body as { order: Order }).order;
  expect(paid.status).toBe('PAID');
  return paid;
}
