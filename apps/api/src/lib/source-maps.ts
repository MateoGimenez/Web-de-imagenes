import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { SourceMapConsumer } from 'source-map-js';
import type { Logger } from './logger.js';

/**
 * Traduce el stack de un error del navegador (código minificado) al código original, con los
 * source maps de la web. Los maps NO se publican: viajan en la imagen de la API y solo se leen
 * acá. Funciona igual con Sentry o GlitchTip y no necesita ningún token.
 */
export interface StackTranslator {
  translate(stack: string): Promise<string>;
}

export const noopStackTranslator: StackTranslator = {
  translate: (stack) => Promise.resolve(stack),
};

/** `…/assets/index-a1b2c3.js:1:2345`: la parte de un frame que dice dónde está. */
const LOCATION = /((?:https?:\/\/[^\s()@/]+)?\/assets\/([\w.-]+\.js)):(\d+):(\d+)/;
/** Nombre de archivo seguro (nada de `..` ni barras): se usa para armar una ruta en disco. */
const SAFE_FILE = /^[\w-]+(?:\.[\w-]+)*\.js$/;
/** Un map más grande que esto no es de nuestra web. */
const MAX_MAP_BYTES = 20 * 1024 * 1024;
/** Cuántos maps se guardan parseados (cada deploy trae unos pocos archivos). */
const CACHE_SIZE = 30;

/** `../../src/pages/Visor.tsx` → `src/pages/Visor.tsx`; deja solo lo útil de node_modules. */
export function cleanSourcePath(source: string): string {
  const fromModules = source.lastIndexOf('node_modules/');
  if (fromModules !== -1) return source.slice(fromModules);
  return source.replace(/^(?:webpack:\/\/\/?)?(?:\.\.?\/)+/, '');
}

export function createStackTranslator(directory: string, logger: Logger): StackTranslator {
  // Se guarda la promesa: dos frames del mismo archivo leen el map una sola vez.
  // null = no hay map para ese archivo (no se vuelve a buscar).
  const cache = new Map<string, Promise<SourceMapConsumer | null>>();

  async function read(file: string): Promise<SourceMapConsumer | null> {
    const path = join(directory, `${file}.map`);
    try {
      if ((await stat(path)).size > MAX_MAP_BYTES) return null;
      return new SourceMapConsumer(await readFile(path, 'utf8'));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        logger.warn({ err: error, file }, 'No se pudo leer un source map de la web');
      }
      return null;
    }
  }

  function load(file: string): Promise<SourceMapConsumer | null> {
    let entry = cache.get(file);
    if (!entry) {
      if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value ?? '');
      entry = read(file);
      cache.set(file, entry);
    }
    return entry;
  }

  async function translateLine(line: string): Promise<string> {
    const match = LOCATION.exec(line);
    const [whole, , file, lineText, columnText] = match ?? [];
    if (!match || !whole || !file || !SAFE_FILE.test(file)) return line;
    const consumer = await load(file);
    if (!consumer) return line;
    // En el stack las columnas empiezan en 1; en el source map, en 0.
    const original = consumer.originalPositionFor({
      line: Number(lineText),
      column: Number(columnText) - 1,
    });
    if (!original.source) return line;
    const where = `${cleanSourcePath(original.source)}:${String(original.line)}:${String(original.column + 1)}`;
    return line.replace(whole, where);
  }

  return {
    async translate(stack) {
      const lines = await Promise.all(stack.split('\n').map(translateLine));
      return lines.join('\n');
    },
  };
}

/** Sin carpeta configurada (desarrollo) no traduce nada: ahí el código no está minificado. */
export function stackTranslatorFromDir(directory: string | undefined, logger: Logger) {
  return directory ? createStackTranslator(directory, logger) : noopStackTranslator;
}
