/**
 * Genera el "tile" de la marca de agua como PNG y lo guarda en base64 dentro del código.
 * Se ejecuta UNA vez (o cuando se quiera cambiar el texto): así el servidor no depende
 * de tener fuentes instaladas para dibujar texto.
 *
 * Uso: pnpm --filter @app/api watermark:generate  (y después images:regenerate para las fotos ya subidas)
 */
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';

// La marca de la web en cada vista previa: WATERMARK_TEXT o, si no está, el nombre de la marca.
const BRAND = (process.env.WATERMARK_TEXT ?? process.env.VITE_BRAND_NAME ?? '').trim();
const TEXT = (BRAND ? `${BRAND} · MUESTRA` : 'MUESTRA · SIN DESBLOQUEAR')
  .toUpperCase()
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;');
const WIDTH = 520;
const HEIGHT = 300;

// Dos líneas por tile, corridas entre sí: al repetirse cubren toda la foto en diagonal, así no
// queda ninguna zona limpia para recortar.
const line = (x: number, y: number) => `
    <text x="${String(x)}" y="${String(y + 2)}" fill="black" fill-opacity="0.35">${TEXT}</text>
    <text x="${String(x)}" y="${String(y)}" fill="white" fill-opacity="0.62">${TEXT}</text>`;

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
  <g transform="rotate(-24 ${WIDTH / 2} ${HEIGHT / 2})" font-family="Arial, Helvetica, Liberation Sans, DejaVu Sans, sans-serif"
     font-size="32" font-weight="700" letter-spacing="3" text-anchor="middle">${line(WIDTH * 0.38, HEIGHT * 0.32)}${line(WIDTH * 0.62, HEIGHT * 0.78)}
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
