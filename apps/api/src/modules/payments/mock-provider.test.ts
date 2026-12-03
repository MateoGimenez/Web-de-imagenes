import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createMockProvider, MOCK_SIGNATURE_HEADER, mockPaymentPayload } from './mock-provider.js';
import { InvalidWebhookError } from './payment-provider.js';

const NOW = 1_800_000_000;
const options = { secret: 's'.repeat(32), appUrl: 'http://localhost:5173', toleranceSeconds: 300 };
const provider = createMockProvider({ ...options, now: () => NOW });
const purchase = { id: randomUUID(), priceCents: 1500, currency: 'ARS' };

describe('MockPaymentProvider', () => {
  it('acepta un webhook bien firmado y lo traduce a un evento', async () => {
    const payload = mockPaymentPayload(purchase, 'approved');
    const event = await provider.parseWebhook(provider.buildWebhook(payload));
    expect(event).toEqual({
      kind: 'approved',
      purchaseId: purchase.id,
      providerPaymentId: payload.data.paymentId,
      amountCents: 1500,
      currency: 'ARS',
    });
  });

  it('rechaza un cuerpo modificado después de firmar', async () => {
    const request = provider.buildWebhook(mockPaymentPayload(purchase, 'approved'));
    const tampered = request.rawBody.toString().replace('1500', '999999');
    await expect(
      provider.parseWebhook({ ...request, rawBody: Buffer.from(tampered) }),
    ).rejects.toThrow(InvalidWebhookError);
  });

  it('rechaza una firma hecha con otro secreto', async () => {
    const other = createMockProvider({ ...options, secret: 'x'.repeat(32), now: () => NOW });
    const request = other.buildWebhook(mockPaymentPayload(purchase, 'approved'));
    await expect(provider.parseWebhook(request)).rejects.toThrow('Firma inválida');
  });

  it('rechaza webhooks sin firma o vencidos', async () => {
    const request = provider.buildWebhook(mockPaymentPayload(purchase, 'approved'));
    await expect(provider.parseWebhook({ ...request, headers: {} })).rejects.toThrow(
      InvalidWebhookError,
    );

    const later = createMockProvider({ ...options, now: () => NOW + 301 });
    await expect(later.parseWebhook(request)).rejects.toThrow('vencido');
  });

  it('traduce una devolución parcial firmada', async () => {
    const request = provider.buildWebhook({
      id: 'evt_parcial',
      type: 'payment.partially_refunded',
      data: { paymentId: 'mock_1', refundedCents: 300 },
    });
    await expect(provider.parseWebhook(request)).resolves.toEqual({
      kind: 'partially_refunded',
      providerPaymentId: 'mock_1',
      refundedCents: 300,
    });
  });

  it('rechaza contenido que no respeta el formato aunque esté firmado', async () => {
    const request = provider.buildWebhook({
      ...mockPaymentPayload(purchase, 'approved'),
      data: { ...mockPaymentPayload(purchase, 'approved').data, amountCents: 10.5 },
    });
    expect(request.headers[MOCK_SIGNATURE_HEADER]).toBeTypeOf('string');
    await expect(provider.parseWebhook(request)).rejects.toThrow('Contenido inválido');
  });

  it('el checkout apunta a la página de prueba de la web', async () => {
    const session = await provider.createCheckout({
      purchaseId: purchase.id,
      description: '100 coins',
      coins: 100,
      priceCents: 1500,
      currency: 'ARS',
      payerEmail: 'a@b.com',
      returnUrl: 'http://localhost:5173/pagos/resultado/x',
      cancelUrl: 'http://localhost:5173/cuenta',
    });
    expect(session.checkoutUrl).toBe(`http://localhost:5173/pagos/prueba/${purchase.id}`);
  });
});
