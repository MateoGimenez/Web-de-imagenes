/**
 * Genera el "tile" de la marca de agua como PNG y lo guarda en base64 dentro del código.
 * Se ejecuta UNA vez (o cuando se quiera cambiar el texto): así el servidor no depende
 * de tener fuentes instaladas para dibujar texto.
 *
 * Uso: pnpm --filter @app/api watermark:generate
 */
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const TEXT = 'MUESTRA · SIN DESBLOQUEAR';
const WIDTH = 520;
const HEIGHT = 300;

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
  <g transform="rotate(-24 ${WIDTH / 2} ${HEIGHT / 2})" font-family="Inter, DejaVu Sans, sans-serif"
     font-size="30" font-weight="700" letter-spacing="3" text-anchor="middle">
    <text x="${WIDTH / 2}" y="${HEIGHT / 2 + 2}" fill="black" fill-opacity="0.35">${TEXT}</text>
    <text x="${WIDTH / 2}" y="${HEIGHT / 2}" fill="white" fill-opacity="0.6">${TEXT}</text>
  </g>
</svg>`;

const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
const output = new URL('../modules/images/watermark-tile.generated.ts', import.meta.url);

await writeFile(
  output,
  `// Archivo generado por src/scripts/generate-watermark.ts. No editar a mano.\n` +
    `export const WATERMARK_TILE_PNG_BASE64 =\n  '${png.toString('base64')}';\n`,
);
console.log(`Marca de agua generada (${png.length} bytes) en ${output.pathname}`);
