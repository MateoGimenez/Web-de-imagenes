import type { PublicImage } from '@app/shared';
import { describe, expect, it } from 'vitest';
import { cartTotal, createCartStore } from './cart-store';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => {
      data.clear();
    },
    getItem: (key) => data.get(key) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (key) => {
      data.delete(key);
    },
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

const image = (id: string, extra: Partial<PublicImage> = {}) =>
  ({
    id,
    title: `Foto ${id}`,
    thumbUrl: `/t/${id}.jpg`,
    priceCoins: 20,
    creatorHandle: 'fotos',
    access: 'locked',
    ...extra,
  }) as PublicImage;

describe('carrito', () => {
  it('agrega fotos bloqueadas una sola vez y suma el total', () => {
    const store = createCartStore(memoryStorage());
    expect(store.add(image('a'), 1)).toBe(true);
    expect(store.add(image('a'), 1)).toBe(true);
    expect(store.add(image('b', { priceCoins: 35 }), 2)).toBe(true);
    expect(store.getSnapshot().map((item) => item.id)).toEqual(['a', 'b']);
    expect(cartTotal(store.getSnapshot())).toBe(55);
  });

  it('no agrega fotos gratis ni las que ya son tuyas', () => {
    const store = createCartStore(memoryStorage());
    expect(store.add(image('a', { access: 'free', priceCoins: null }), null)).toBe(false);
    expect(store.add(image('b', { access: 'unlocked' }), null)).toBe(false);
    expect(store.getSnapshot()).toEqual([]);
  });

  it('se guarda y se recupera del almacenamiento; quitar y vaciar', () => {
    const storage = memoryStorage();
    const store = createCartStore(storage);
    store.add(image('a'), 1);
    store.add(image('b'), 2);
    expect(createCartStore(storage).getSnapshot()).toHaveLength(2);
    store.remove('a');
    expect(store.getSnapshot().map((item) => item.id)).toEqual(['b']);
    store.clear();
    expect(createCartStore(storage).getSnapshot()).toEqual([]);
  });

  it('ignora datos rotos guardados', () => {
    const storage = memoryStorage();
    storage.setItem('carrito', '{roto');
    expect(createCartStore(storage).getSnapshot()).toEqual([]);
    storage.setItem('carrito', JSON.stringify([{ id: 1 }]));
    expect(createCartStore(storage).getSnapshot()).toEqual([]);
  });
});
