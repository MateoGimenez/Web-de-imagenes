import { animate, m, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useEffect } from 'react';
import { DURATION, EASE_OUT } from '../../lib/motion';

/** Último valor mostrado de cada cifra con `id`, para no volver a contar desde 0 al volver. */
const lastShown = new Map<string, number>();

/**
 * Cifra que cuenta hasta su valor, como un marcador.
 * La primera vez cuenta desde 0. Si tiene `id` (p. ej. "saldo"), al volver a la pantalla cuenta
 * desde el último valor que mostró: el saldo después de una compra sube de 500 a 600, no de 0.
 * Con reduced motion muestra el valor directo. La cuenta la dibuja motion sin re-renderizar
 * React, y los lectores de pantalla reciben solo el valor final.
 */
export function CountUp({
  value,
  format,
  className,
  id,
}: {
  value: number;
  format: (n: number) => string;
  className?: string;
  id?: string;
}) {
  const reduced = useReducedMotion();
  const current = useMotionValue(reduced ? value : id ? (lastShown.get(id) ?? 0) : 0);
  const text = useTransform(current, (n) => format(Math.round(n)));

  useEffect(() => {
    if (id) lastShown.set(id, value);
    if (reduced) {
      current.jump(value);
      return;
    }
    const controls = animate(current, value, { duration: DURATION.focal, ease: EASE_OUT });
    return () => {
      controls.stop();
    };
  }, [value, reduced, current, id]);

  return (
    <span className={className}>
      <m.span aria-hidden>{text}</m.span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
