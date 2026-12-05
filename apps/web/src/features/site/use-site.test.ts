import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { refreshSite, SITE_KEY } from './use-site';

const site = (percent: number) => ({
  whatsappNumber: '5491100000000',
  photographerHandle: 'estudio',
  creatorSignupOpen: false,
  currency: 'ARS',
  discountTiers: [{ minPhotos: 3, percent }],
  images: [],
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('refreshSite', () => {
  it('pide /api/site salteando la caché del navegador y deja lo nuevo en la consulta', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(Response.json(site(20))));
    vi.stubGlobal('fetch', fetchMock);
    const client = new QueryClient();
    client.setQueryData(SITE_KEY, site(10));

    await refreshSite(client);

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/site',
      expect.objectContaining({ method: 'GET', cache: 'no-cache' }),
    );
    expect(client.getQueryData<ReturnType<typeof site>>(SITE_KEY)?.discountTiers).toEqual([
      { minPhotos: 3, percent: 20 },
    ]);
  });
});
