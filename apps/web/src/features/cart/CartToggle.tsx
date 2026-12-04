import { MAX_CART_PHOTOS, type PublicImage } from '@app/shared';
import { Check, Plus } from 'lucide-react';
import { useToast } from '../../components/ui/toast-context';
import { formatPhotoNumber } from '../images/numbering';
import { cart, useInCart } from './cart-store';

function toggle(
  image: PublicImage,
  number: number | null,
  inCart: boolean,
  toast: ReturnType<typeof useToast>,
) {
  if (inCart) {
    cart.remove(image.id);
    return;
  }
  if (!cart.add(image, number))
    toast({
      tone: 'info',
      message: `Tu carrito llegó al máximo de ${String(MAX_CART_PHOTOS)} fotos: pagá estas y seguí después.`,
    });
}

/** Botón cuadrado en la esquina de la copia: suma o quita la foto del carrito. */
export function CartCornerToggle({ image, number }: { image: PublicImage; number: number | null }) {
  const inCart = useInCart(image.id);
  const toast = useToast();
  const name = number === null ? image.title : `la foto Nº ${formatPhotoNumber(number)}`;
  return (
    <button
      type="button"
      aria-pressed={inCart}
      aria-label={inCart ? `Quitar ${name} del carrito` : `Agregar ${name} al carrito`}
      onClick={() => {
        toggle(image, number, inCart, toast);
      }}
      className={`absolute top-3 right-3 z-10 grid size-10 place-items-center border shadow-[0_6px_14px_-8px_oklch(0_0_0/0.6)] transition-colors duration-200 sm:top-4 sm:right-4 ${
        inCart
          ? 'border-ink bg-ink text-paper-raised hover:bg-club-deep'
          : 'border-line bg-paper-raised/92 text-ink hover:border-ink hover:bg-paper-raised'
      }`}
    >
      {inCart ? <Check aria-hidden className="size-5" /> : <Plus aria-hidden className="size-5" />}
    </button>
  );
}

/** Botón de texto para el visor: "Agregar al carrito" / "En el carrito". */
export function CartTextToggle({ image, number }: { image: PublicImage; number: number | null }) {
  const inCart = useInCart(image.id);
  const toast = useToast();
  return (
    <button
      type="button"
      aria-pressed={inCart}
      onClick={() => {
        toggle(image, number, inCart, toast);
      }}
      className={`inline-flex h-12 items-center gap-2 border px-4 font-semibold transition-colors ${
        inCart
          ? 'border-ink bg-paper-sunken text-ink'
          : 'border-ink/70 text-ink hover:bg-ink hover:text-paper-raised'
      }`}
    >
      {inCart ? <Check aria-hidden className="size-5" /> : <Plus aria-hidden className="size-5" />}
      {inCart ? 'En el carrito' : 'Agregar al carrito'}
    </button>
  );
}
