import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { MY_ORDERS_KEY } from '../account/use-my-orders';
import { refreshAfterPayment } from './use-orders';

describe('refreshAfterPayment', () => {
  it('refresca Mi cuenta (compras y fotos) pero no la consulta de espera del pedido', async () => {
    const client = new QueryClient();
    const keys = [MY_ORDERS_KEY, ['orders', 'abc'], ['unlocks'], ['orders', 'abc', 'settle']];
    for (const key of keys) client.setQueryData(key, { ok: true });

    await refreshAfterPayment(client);

    const stale = (key: readonly unknown[]) =>
      client.getQueryCache().find({ queryKey: key, exact: true })?.state.isInvalidated;
    expect(stale(MY_ORDERS_KEY)).toBe(true);
    expect(stale(['orders', 'abc'])).toBe(true);
    expect(stale(['unlocks'])).toBe(true);
    expect(stale(['orders', 'abc', 'settle'])).toBe(false);
  });
});
