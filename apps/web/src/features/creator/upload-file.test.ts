import { describe, expect, it } from 'vitest';
import { titleFromFilename, validateImageFile } from './upload-file';

describe('archivo a subir', () => {
  it('acepta JPG, PNG y WebP dentro del tamaño', () => {
    expect(validateImageFile({ type: 'image/jpeg', size: 1000 }, 15)).toBeNull();
    expect(validateImageFile({ type: 'image/webp', size: 15 * 1024 * 1024 }, 15)).toBeNull();
  });

  it('rechaza otros tipos y archivos muy pesados', () => {
    expect(validateImageFile({ type: 'image/gif', size: 10 }, 15)).toBe('Solo JPG, PNG o WebP.');
    expect(validateImageFile({ type: 'image/png', size: 16 * 1024 * 1024 }, 15)).toBe(
      'La imagen pesa más de 15 MB.',
    );
  });

  it('sugiere un título a partir del nombre del archivo', () => {
    expect(titleFromFilename('final_copa-2026.jpg')).toBe('final copa 2026');
    expect(titleFromFilename('IMG 0001.JPEG')).toBe('IMG 0001');
    expect(titleFromFilename('a'.repeat(200) + '.png')).toHaveLength(120);
  });
});
