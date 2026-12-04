import sharp from 'sharp';
import { expect } from 'vitest';
import { type Agent, prisma } from './helpers.js';

interface LoggedIn {
  agent: Agent;
  csrfToken: string;
  email: string;
}

/** Paquete de coins nuevo (cada test crea los suyos para no pisarse con otros archivos). */
export function createPackage(coins: number, priceCents = coins * 10, currency = 'ARS') {
  return prisma.coinPackage.create({
    data: { name: `${String(coins)} coins`, coins, priceCents, currency },
  });
}

/** Inicia una compra por la API. */
export async function startPurchase(user: LoggedIn, packageId: string) {
  const res = await user.agent
    .post('/api/wallet/purchases')
    .set('X-CSRF-Token', user.csrfToken)
    .send({ packageId });
  expect(res.status).toBe(201);
  return res.body as { purchase: { id: string; priceCents: number; currency: string } };
}

/** Compra coins con la pasarela de prueba (pasa por el webhook firmado, como en la vida real). */
export async function buyCoins(user: LoggedIn, coins: number) {
  const pack = await createPackage(coins);
  const { purchase } = await startPurchase(user, pack.id);
  const res = await user.agent
    .post(`/api/wallet/purchases/${purchase.id}/simulate`)
    .set('X-CSRF-Token', user.csrfToken)
    .send({ outcome: 'approved' });
  expect(res.status).toBe(200);
  expect(res.body.purchase.status).toBe('PAID');
  return purchase.id;
}

export async function balanceOf(user: LoggedIn): Promise<number> {
  const res = await user.agent.get('/api/wallet');
  expect(res.status).toBe(200);
  return (res.body as { wallet: { balanceCoins: number } }).wallet.balanceCoins;
}

/** Sube una imagen (de pago si se pasa precio) y devuelve su id. */
export async function uploadImage(creator: LoggedIn, priceCoins?: number): Promise<string> {
  const file = await sharp({
    create: { width: 400, height: 300, channels: 3, background: { r: 10, g: 90, b: 160 } },
  })
    .jpeg()
    .toBuffer();
  const req = creator.agent
    .post('/api/creator/images')
    .set('X-CSRF-Token', creator.csrfToken)
    .field('title', 'Foto')
    .field('isPaid', String(priceCoins !== undefined));
  if (priceCoins !== undefined) void req.field('priceCoins', String(priceCoins));
  const res = await req.attach('file', file, 'foto.jpg');
  expect(res.status).toBe(201);
  return (res.body as { image: { id: string } }).image.id;
}

export function unlock(user: LoggedIn, imageId: string) {
  return user.agent.post(`/api/images/${imageId}/unlock`).set('X-CSRF-Token', user.csrfToken);
}

/**
 * Invariante contable: el saldo de cada wallet es exactamente la suma de sus movimientos,
 * y cada movimiento guarda el saldo resultante correcto.
 */
export async function expectLedgerConsistent(email: string): Promise<void> {
  const wallet = await prisma.wallet.findFirst({
    where: { user: { email } },
    include: { transactions: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] } },
  });
  if (!wallet) return;
  let running = 0;
  for (const tx of wallet.transactions) {
    running += tx.amount;
    expect(tx.balanceAfter).toBe(running);
  }
  expect(wallet.balanceCoins).toBe(running);
}

export function unlockBatch(user: LoggedIn, imageIds: string[]) {
  return user.agent
    .post('/api/images/unlock-batch')
    .set('X-CSRF-Token', user.csrfToken)
    .send({ imageIds });
}
