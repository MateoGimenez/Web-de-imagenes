import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  createMockProvider,
  MOCK_SIGNATURE_HEADER,
  mockPaymentPayload,
} from '../src/modules/payments/mock-provider.js';
import { startOrder, uploadImage } from './orders-helpers.js';
import {
  createTestApp,
  generousLimits,
  prisma,
  TEST_WEBHOOK_SECRET,
  verifiedCreator,
  verifiedUser,
} from './helpers.js';

const WEBHOOK = '/api/webhooks/payments/mock';

describe('webhooks: rate limit para firmas inválidas', () => {
  it('una IP que manda firmas falsas queda frenada, pero los avisos válidos entran', async () => {
    const { app, mailer } = createTestApp({
      config: {
        rateLimits: generousLimits({ webhookFailuresPerIp: { windowMs: 60_000, limit: 2 } }),
      },
    });
    const user = await verifiedUser(app, mailer);
    const creator = await verifiedCreator(app, mailer);

    // Un aviso válido no cuenta para el límite.
    const gateway = createMockProvider({
      secret: TEST_WEBHOOK_SECRET,
      appUrl: 'http://localhost:5173',
      toleranceSeconds: 300,
    });
    const sendValid = async () => {
      const imageId = await uploadImage(creator, 40000);
      const { order } = await startOrder(user, [imageId]);
      const { rawBody, headers } = gateway.buildWebhook(mockPaymentPayload(order, 'approved'));
      return request(app)
        .post(WEBHOOK)
        .set('Content-Type', 'application/json')
        .set(MOCK_SIGNATURE_HEADER, String(headers[MOCK_SIGNATURE_HEADER]))
        .send(rawBody.toString('utf8'));
    };
    for (let i = 0; i < 3; i++) expect((await sendValid()).status).toBe(200);

    const forged = () =>
      request(app)
        .post(WEBHOOK)
        .set('Content-Type', 'application/json')
        .set(MOCK_SIGNATURE_HEADER, 't=1,v1=firma-falsa')
        .send('{"orderId":"x","status":"approved"}');
    expect((await forged()).status).toBe(400);
    expect((await forged()).status).toBe(400);
    expect((await forged()).status).toBe(429);
    expect(await prisma.unlock.count({ where: { user: { email: user.email } } })).toBe(3);
  });
});
