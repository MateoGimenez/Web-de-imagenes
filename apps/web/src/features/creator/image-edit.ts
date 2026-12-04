import {
  type CreatorImage,
  imageDescriptionSchema,
  imageTitleSchema,
  priceCentsSchema,
  type UpdateImageInput,
} from '@app/shared';
import { parsePriceInput } from '../../lib/money';
import type { FieldErrors } from '../../lib/forms';

/** Gratis, el precio de su evento o un precio propio. */
export type ImagePricing = 'free' | 'event' | 'custom';

export interface ImageEditValues {
  title: string;
  description: string;
  pricing: ImagePricing;
  /** Texto del campo de precio en pesos (solo cuenta con `custom`; puede venir mal escrito). */
  price: string;
}

type Result = { ok: true; input: UpdateImageInput } | { ok: false; errors: FieldErrors };

/** Cómo se cobra hoy una foto. */
export function currentPricing(
  image: Pick<CreatorImage, 'isPaid' | 'customPriceCents'>,
): ImagePricing {
  if (!image.isPaid) return 'free';
  return image.customPriceCents === null ? 'event' : 'custom';
}

/**
 * Arma el PATCH con SOLO lo que cambió (validado con los esquemas compartidos).
 * Así no se regeneran vistas previas ni se toca el precio si no hace falta.
 * `priceCents: null` = volver al precio del evento.
 */
export function buildImageUpdate(
  image: Pick<CreatorImage, 'title' | 'description' | 'isPaid' | 'customPriceCents'>,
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

  switch (values.pricing) {
    case 'free':
      if (image.isPaid) input.isPaid = false;
      break;
    case 'event':
      if (!image.isPaid) input.isPaid = true;
      if (image.customPriceCents !== null) input.priceCents = null;
      break;
    case 'custom': {
      const cents = parsePriceInput(values.price);
      const valid = cents === null ? null : priceCentsSchema.safeParse(cents);
      if (cents === null || !valid?.success) {
        errors.price =
          valid?.error?.issues[0]?.message ?? 'Escribí el precio en pesos, p. ej. 2000 o 2.500';
      } else {
        if (!image.isPaid) input.isPaid = true;
        if (cents !== image.customPriceCents) input.priceCents = cents;
      }
      break;
    }
  }

  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, input };
}
