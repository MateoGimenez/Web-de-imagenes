import {
  type CreatorImage,
  imageDescriptionSchema,
  imageTitleSchema,
  type UpdateImageInput,
} from '@app/shared';
import type { FieldErrors } from '../../lib/forms';

export interface ImageEditValues {
  title: string;
  description: string;
  isPaid: boolean;
  /** Texto del campo de precio (puede venir vacío o mal escrito). */
  price: string;
}

type Result = { ok: true; input: UpdateImageInput } | { ok: false; errors: FieldErrors };

/**
 * Arma el PATCH con SOLO lo que cambió (validado con los esquemas compartidos).
 * Así no se regeneran vistas previas ni se toca el precio si no hace falta.
 */
export function buildImageUpdate(
  image: Pick<CreatorImage, 'title' | 'description' | 'isPaid' | 'priceCoins'>,
  values: ImageEditValues,
): Result {
  const errors: FieldErrors = {};
  const input: UpdateImageInput = {};

  const title = imageTitleSchema.safeParse(values.title);
  if (!title.success) errors.title = title.error.issues[0]?.message;
  else if (title.data !== image.title) input.title = title.data;

  const description = imageDescriptionSchema.safeParse(values.description);
  if (!description.success) errors.description = description.error.issues[0]?.message;
  else {
    const next = description.data === '' ? null : description.data;
    if (next !== image.description) input.description = next;
  }

  if (values.isPaid) {
    const price = Number(values.price.trim());
    if (values.price.trim() === '' || !Number.isInteger(price) || price <= 0) {
      errors.priceCoins = 'El precio tiene que ser un número entero de coins, mayor que 0';
    } else {
      if (!image.isPaid) input.isPaid = true;
      if (price !== image.priceCoins || !image.isPaid) input.priceCoins = price;
    }
  } else if (image.isPaid) {
    input.isPaid = false;
  }

  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, input };
}
