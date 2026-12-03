import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useEffect } from 'react';
import { DURATION, EASE_OUT } from '../../lib/motion';

/**
 * Cifra que cuenta hasta su valor, como un marcador.
 * La primera vez cuenta desde 0; si el valor cambia (p. ej. el saldo después de una compra),
 * cuenta desde el que mostraba. Con reduced motion muestra el valor directo.
 * La cuenta la dibuja motion sin re-renderizar React, y los lectores de pantalla reciben
 * solo el valor final.
 */
export function CountUp({
  value,
  format,
  className,
}: {
  value: number;
  format: (n: number) => string;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const current = useMotionValue(reduced ? value : 0);
  const text = useTransform(current, (n) => format(Math.round(n)));

  useEffect(() => {
    if (reduced) {
      current.jump(value);
      return;
    }
    const controls = animate(current, value, { duration: DURATION.focal, ease: EASE_OUT });
    return () => {
      controls.stop();
    };
  }, [value, reduced, current]);

  return (
    <span className={className}>
      <motion.span aria-hidden>{text}</motion.span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
