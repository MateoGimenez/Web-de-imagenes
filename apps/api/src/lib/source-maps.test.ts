import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pino from 'pino';
import { SourceMapGenerator } from 'source-map-js';
import { beforeAll, describe, expect, it } from 'vitest';
import { cleanSourcePath, createStackTranslator, stackTranslatorFromDir } from './source-maps.js';

const logger = pino({ level: 'silent' });
let dir: string;

/** Map de prueba: la columna 200 (base 0: 199) de la línea 1 viene de Visor.tsx:42:7. */
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'maps-'));
  const map = new SourceMapGenerator({ file: 'index-abc.js' });
  map.addMapping({
    generated: { line: 1, column: 199 },
    original: { line: 42, column: 6 },
    source: '../../src/pages/Visor.tsx',
  });
  map.addMapping({
    generated: { line: 1, column: 500 },
    original: { line: 10, column: 0 },
    source: '../../node_modules/.pnpm/react-dom@19/node_modules/react-dom/cjs/client.js',
  });
  await writeFile(join(dir, 'index-abc.js.map'), map.toString());
  await writeFile(join(dir, 'roto.js.map'), '{ esto no es json');
});

describe('createStackTranslator', () => {
  it('traduce frames de Chrome y de Firefox/Safari al código original', async () => {
    const translator = createStackTranslator(dir, logger);
    const stack = [
      "TypeError: Cannot read properties of undefined (reading 'id')",
      '    at Ce (https://fotos.ejemplo.com/assets/index-abc.js:1:200)',
      '    at https://fotos.ejemplo.com/assets/index-abc.js:1:501',
      'Ce@https://fotos.ejemplo.com/assets/index-abc.js:1:200',
    ].join('\n');

    expect((await translator.translate(stack)).split('\n')).toEqual([
      "TypeError: Cannot read properties of undefined (reading 'id')",
      '    at Ce (src/pages/Visor.tsx:42:7)',
      '    at node_modules/react-dom/cjs/client.js:10:1',
      'Ce@src/pages/Visor.tsx:42:7',
    ]);
  });

  it('deja igual lo que no puede traducir (sin map, map roto, otro origen o sin posición)', async () => {
    const translator = createStackTranslator(dir, logger);
    const lines = [
      '    at a (https://fotos.ejemplo.com/assets/otro-123.js:1:200)',
      '    at b (https://fotos.ejemplo.com/assets/roto.js:1:200)',
      '    at c (https://cdn.ajeno.com/lib.js:1:200)',
      '    at d (https://fotos.ejemplo.com/assets/index-abc.js:9:9)',
    ];
    expect(await translator.translate(lines.join('\n'))).toBe(lines.join('\n'));
  });

  it('nunca lee fuera de la carpeta de maps', async () => {
    const translator = createStackTranslator(dir, logger);
    const evil = '    at x (https://fotos.ejemplo.com/assets/../../etc/passwd.js:1:1)';
    expect(await translator.translate(evil)).toBe(evil);
  });

  it('sin carpeta configurada no traduce nada', async () => {
    const stack = '    at Ce (https://fotos.ejemplo.com/assets/index-abc.js:1:200)';
    expect(await stackTranslatorFromDir(undefined, logger).translate(stack)).toBe(stack);
  });
});

describe('cleanSourcePath', () => {
  it('saca los ../ del principio y acorta node_modules', () => {
    expect(cleanSourcePath('../../src/App.tsx')).toBe('src/App.tsx');
    expect(cleanSourcePath('webpack:///./src/App.tsx')).toBe('src/App.tsx');
    expect(cleanSourcePath('../../node_modules/.pnpm/x@1/node_modules/x/index.js')).toBe(
      'node_modules/x/index.js',
    );
  });
});
