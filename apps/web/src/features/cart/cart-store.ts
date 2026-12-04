import { MAX_CART_PHOTOS, type PublicImage } from '@app/shared';
import { useSyncExternalStore } from 'react';

/** Lo que el carrito recuerda de cada foto (lo justo para mostrarla y cotizarla). */
export interface CartItem {
  id: string;
  title: string;
  /** Miniatura con marca de agua (URL firmada: puede vencer; la web la oculta si falla). */
  thumbUrl: string;
  /** Precio que se vio al agregarla. La API lo recalcula al crear el pedido. */
  priceCents: number;
  /** Número de la foto en su evento (null si no aplica). */
  number: number | null;
}

const KEY = 'carrito';

/**
 * El carrito vive en localStorage: sobrevive a recargar la página y a ir a pagar a Mercado Pago,
 * y se sincroniza entre pestañas. Solo guarda fotos bloqueadas de pago. Los datos de otra versión
 * (p. ej. con precios en coins) se descartan solos al leerlos.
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
    typeof v.priceCents === 'number' &&
    Number.isInteger(v.priceCents) &&
    v.priceCents > 0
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
      if (!canAddToCart(image) || image.priceCents === null) return false;
      if (items.some((item) => item.id === image.id)) return true;
      if (items.length >= MAX_CART_PHOTOS) return false;
      set([
        ...items,
        {
          id: image.id,
          title: image.title,
          thumbUrl: image.thumbUrl,
          priceCents: image.priceCents,
          number,
        },
      ]);
      return true;
    },
    /** Vuelve a cargar fotos de un pedido que no se pagó (sin duplicar ni pasarse del máximo). */
    addItems(extra: readonly CartItem[]) {
      const known = new Set(items.map((item) => item.id));
      const fresh = extra.filter((item) => isItem(item) && !known.has(item.id));
      if (fresh.length > 0) set([...items, ...fresh].slice(0, MAX_CART_PHOTOS));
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

/** Precios de las fotos del carrito (para quoteCart). */
export const cartPrices = (items: readonly CartItem[]) => items.map((item) => item.priceCents);

/** ¿Esta foto se puede sumar al carrito? Solo las bloqueadas de pago. */
export const canAddToCart = (image: Pick<PublicImage, 'access' | 'priceCents'>) =>
  image.access === 'locked' && image.priceCents !== null;

/** ¿Esta foto está en el carrito? */
export function useInCart(id: string): boolean {
  return useCart().some((item) => item.id === id);
}

/**
 * Panel del carrito abierto o cerrado. Vive afuera de la isla para que otros lugares (el
 * encabezado, "Comprar ahora" en el visor) puedan abrirlo.
 */
let panelOpen = false;
const panelListeners = new Set<() => void>();

export const cartPanel = {
  get: () => panelOpen,
  set(open: boolean) {
    if (open === panelOpen) return;
    panelOpen = open;
    panelListeners.forEach((listener) => {
      listener();
    });
  },
  subscribe: (listener: () => void) => {
    panelListeners.add(listener);
    return () => panelListeners.delete(listener);
  },
};

export function useCartPanelOpen(): boolean {
  return useSyncExternalStore(cartPanel.subscribe, cartPanel.get, cartPanel.get);
}

/** "Comprar ahora": suma la foto y abre el carrito para pagar. false si no entró. */
export function buyNow(image: PublicImage, number: number | null): boolean {
  const added = cart.add(image, number);
  if (added) cartPanel.set(true);
  return added;
}
