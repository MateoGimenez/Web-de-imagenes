import { describe, expect, it } from 'vitest';
import { clearReturnTo, peekReturnTo, photoPath, saveReturnTo } from './return-to';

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

describe('volver a la foto después de pagar', () => {
  it('arma el enlace a una foto del perfil', () => {
    expect(photoPath('juan', 'abc')).toBe('/c/juan?foto=abc');
  });

  it('guarda, lee y borra una ruta interna', () => {
    const storage = memoryStorage();
    saveReturnTo('/c/juan?foto=abc', storage);
    expect(peekReturnTo(storage)).toBe('/c/juan?foto=abc');
    expect(peekReturnTo(storage)).toBe('/c/juan?foto=abc'); // leer no la borra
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
