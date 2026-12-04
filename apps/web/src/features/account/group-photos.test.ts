import type { PublicImage, UnlockedImage } from '@app/shared';
import { describe, expect, it } from 'vitest';
import { downloadFileName, extensionFor } from './download';
import { groupByEvent, type PhotoEvent } from './group-photos';
import { recentPendingOrder } from './use-my-orders';

const ORDER_A = '00000000-0000-4000-8000-00000000000a';
const ORDER_B = '00000000-0000-4000-8000-00000000000b';

const FIESTA: PhotoEvent = {
  slug: 'fiesta',
  title: 'Fiesta',
  eventDate: '2026-05-01',
  isPublic: true,
};
const TORNEO: PhotoEvent = { slug: 'torneo', title: 'Torneo', eventDate: null, isPublic: false };

let seq = 0;
function photo(album: PhotoEvent | null, createdAt: string, unlockedAt: string): UnlockedImage {
  seq += 1;
  const id = `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;
  const image: PublicImage = {
    id,
    title: `Foto ${String(seq)}`,
    description: null,
    isPaid: true,
    priceCents: 200_000,
    width: 3000,
    height: 2000,
    thumbUrl: 'https://example.com/t.webp',
    previewUrl: 'https://example.com/p.webp',
    createdAt,
    creatorHandle: 'foto',
    albumId: null,
    access: 'unlocked',
  };
  return {
    unlockId: id,
    unlockedAt,
    paidCents: 200_000,
    currency: 'ARS',
    orderId: null,
    album,
    image,
  };
}

describe('groupByEvent', () => {
  it('agrupa por evento, el más reciente arriba y las sueltas al final', () => {
    const groups = groupByEvent([
      photo(null, '2026-01-01T00:00:00Z', '2026-12-03T00:00:00Z'),
      photo(FIESTA, '2026-05-01T10:00:00Z', '2026-06-01T00:00:00Z'),
      photo(TORNEO, '2026-09-01T10:00:00Z', '2026-12-01T00:00:00Z'),
      photo(FIESTA, '2026-05-01T09:00:00Z', '2026-06-01T00:00:00Z'),
    ]);
    expect(groups.map((g) => g.album?.title ?? 'sueltas')).toEqual(['Torneo', 'Fiesta', 'sueltas']);
    // Adentro del evento, en el orden en que se sacaron.
    expect(groups[1]?.photos.map((p) => p.image.createdAt)).toEqual([
      '2026-05-01T09:00:00Z',
      '2026-05-01T10:00:00Z',
    ]);
  });

  it('sin fotos no hay grupos', () => {
    expect(groupByEvent([])).toEqual([]);
  });
});

describe('downloadFileName', () => {
  it('arma un nombre sin tildes ni espacios', () => {
    expect(downloadFileName('La entrada ¡Ñandú!', 'Egresados 2026')).toBe(
      'egresados-2026-la-entrada-nandu',
    );
  });

  it('nunca queda vacío', () => {
    expect(downloadFileName('★★★')).toBe('foto');
  });

  it('reconoce la extensión por el tipo', () => {
    expect(extensionFor('image/webp')).toBe('webp');
    expect(extensionFor('image/jpeg; charset=binary')).toBe('jpg');
    expect(extensionFor('application/octet-stream')).toBe('jpg');
  });
});

describe('recentPendingOrder', () => {
  const base = {
    items: [],
    subtotalCents: 0,
    discountPercent: 0,
    discountCents: 0,
    totalCents: 0,
    currency: 'ARS',
    paidAt: null,
  };
  const now = new Date('2026-12-04T12:00:00Z').getTime();

  it('solo avisa de pagos pendientes recientes', () => {
    const old = {
      ...base,
      id: ORDER_A,
      status: 'PENDING' as const,
      createdAt: '2026-11-01T00:00:00Z',
    };
    const fresh = { ...old, id: ORDER_B, createdAt: '2026-12-04T10:00:00Z' };
    expect(recentPendingOrder([old], now)).toBeUndefined();
    expect(recentPendingOrder([fresh, old], now)?.id).toBe(ORDER_B);
  });
});
