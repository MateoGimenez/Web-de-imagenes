import { MAX_CART_PHOTOS, type PublicImage } from '@app/shared';
import { useSyncExternalStore } from 'react';

/** Lo que el carrito recuerda de cada foto (lo justo para mostrarla y cobrarla). */
export interface CartItem {
  id: string;
  title: string;
  thumbUrl: string;
  priceCoins: number;
  creatorHandle: string;
  /** Número de la foto en su evento (null si no aplica). */
  number: number | null;
}

const KEY = 'carrito';

/**
 * El carrito vive en localStorage: sobrevive a recargar la página y a ir a pagar coins, y se
 * sincroniza entre pestañas. Solo guarda fotos bloqueadas de pago.
 */
function read(storage: Storage | undefined): CartItem[] {
  try {
    const raw = storage?.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as CartItem[]).filter(isItem) : [];
  } catch {
    return [];
  }
}

function isItem(value: unknown): value is CartItem {
  const v = value as Partial<CartItem> | null;
  return (
    typeof v?.id === 'string' &&
    typeof v.title === 'string' &&
    typeof v.thumbUrl === 'string' &&
    typeof v.priceCoins === 'number' &&
    typeof v.creatorHandle === 'string'
  );
}

export function createCartStore(storage: Storage | undefined) {
  let items = read(storage);
  const listeners = new Set<() => void>();

  function set(next: CartItem[]) {
    items = next;
    try {
      storage?.setItem(KEY, JSON.stringify(next));
    } catch {
      // Sin espacio o modo privado: el carrito sigue en memoria.
    }
    listeners.forEach((listener) => {
      listener();
    });
  }

  return {
    getSnapshot: () => items,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** Otra pestaña cambió el carrito. */
    reload() {
      items = read(storage);
      listeners.forEach((listener) => {
        listener();
      });
    },
    has: (id: string) => items.some((item) => item.id === id),
    /** Agrega una foto bloqueada de pago. false si no se puede (gratis, ya tuya o carrito lleno). */
    add(image: PublicImage, number: number | null): boolean {
      if (image.access !== 'locked' || image.priceCoins === null) return false;
      if (items.some((item) => item.id === image.id)) return true;
      if (items.length >= MAX_CART_PHOTOS) return false;
      set([
        ...items,
        {
          id: image.id,
          title: image.title,
          thumbUrl: image.thumbUrl,
          priceCoins: image.priceCoins,
          creatorHandle: image.creatorHandle,
          number,
        },
      ]);
      return true;
    },
    remove(ids: string | readonly string[]) {
      const drop = new Set(typeof ids === 'string' ? [ids] : ids);
      if (items.some((item) => drop.has(item.id))) {
        set(items.filter((item) => !drop.has(item.id)));
      }
    },
    clear: () => {
      set([]);
    },
  };
}

export type CartStore = ReturnType<typeof createCartStore>;

const browserStorage = typeof window === 'undefined' ? undefined : window.localStorage;
export const cart = createCartStore(browserStorage);

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === KEY) cart.reload();
  });
}

/** Las fotos del carrito; se vuelve a pintar cuando cambian. */
export function useCart(): readonly CartItem[] {
  return useSyncExternalStore(cart.subscribe, cart.getSnapshot, cart.getSnapshot);
}

/** Total en coins. */
export const cartTotal = (items: readonly CartItem[]) =>
  items.reduce((sum, item) => sum + item.priceCoins, 0);

/** ¿Esta foto se puede sumar al carrito? Solo las bloqueadas de pago. */
export const canAddToCart = (image: PublicImage) =>
  image.access === 'locked' && image.priceCoins !== null;

/** ¿Esta foto está en el carrito? */
export function useInCart(id: string): boolean {
  return useCart().some((item) => item.id === id);
}
