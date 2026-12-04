import { describe, expect, it } from 'vitest';
import { clearReturnTo, peekReturnTo, saveReturnTo } from './return-to';

/** Storage en memoria (los tests corren en Node, sin sessionStorage). */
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
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key);
    },
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

describe('volver al evento después de pagar', () => {
  it('guarda, lee y borra una ruta interna', () => {
    const storage = memoryStorage();
    saveReturnTo('/eventos/final-2026', storage);
    expect(peekReturnTo(storage)).toBe('/eventos/final-2026');
    expect(peekReturnTo(storage)).toBe('/eventos/final-2026'); // leer no la borra
    clearReturnTo(storage);
    expect(peekReturnTo(storage)).toBeNull();
  });

  it('ignora rutas externas (evita redirecciones abiertas)', () => {
    const storage = memoryStorage();
    saveReturnTo('https://malo.com', storage);
    saveReturnTo('//malo.com', storage);
    expect(peekReturnTo(storage)).toBeNull();

    storage.setItem('returnTo', '//malo.com/x'); // aunque alguien lo escriba a mano
    expect(peekReturnTo(storage)).toBeNull();
  });
});
