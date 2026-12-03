import { stagger as staggerChildrenBy, type Transition, type Variants } from 'motion/react';

/**
 * Lenguaje de movimiento del "programa de partido": cortes secos de imprenta.
 * Todo entra decelerando (nunca rebota) y solo se animan `transform` y `opacity`.
 * Con `prefers-reduced-motion`, <MotionConfig reducedMotion="user"> (en main.tsx) quita los
 * desplazamientos y deja solo los fundidos.
 */

/** Desaceleración exponencial: llega firme, sin rebote. Igual a --ease-out-expo del CSS. */
export const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];
/** Salidas: aceleran y se van rápido. */
export const EASE_IN: [number, number, number, number] = [0.5, 0, 0.75, 0];

/** Duraciones en segundos (200–600 ms). */
export const DURATION = {
  fast: 0.2,
  base: 0.32,
  slow: 0.48,
  focal: 0.6,
} as const;

/** Tope de la demora acumulada en un escalonado: nada hace esperar al usuario. */
export const MAX_STAGGER_DELAY = 0.3;

export const transition = (duration: number = DURATION.base, delay = 0): Transition => ({
  duration,
  delay,
  ease: EASE_OUT,
});

/** Demora de un elemento de una lista según su posición, con tope. */
export function staggerDelay(index: number, step = 0.05): number {
  return Math.min(index * step, MAX_STAGGER_DELAY);
}

/** Opciones de `whileInView`: una sola vez, apenas asoma. */
export const IN_VIEW_ONCE = { once: true, amount: 0.15 } as const;

/** Sección o bloque que aparece al entrar en pantalla. */
export const reveal: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: transition(DURATION.slow) },
};

/** Contenedor que escalona a sus hijos (los hijos usan `revealItem`). */
export const stagger = (step = 0.07, delayChildren = 0): Variants => ({
  hidden: {},
  visible: {
    transition: { delayChildren: staggerChildrenBy(step, { startDelay: delayChildren }) },
  },
});

export const revealItem: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: transition(DURATION.base) },
};

/** Como `revealItem`, con una demora propia (para elementos que no tienen contenedor escalonado). */
export const revealItemAt = (delay: number): Variants => ({
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: transition(DURATION.base, delay) },
});

/**
 * Línea de titular que sube desde abajo de su renglón, como las letras de un marcador
 * (el renglón lleva `overflow-hidden`, así que solo se mueve con transform).
 */
export const headlineLine: Variants = {
  hidden: { y: '105%' },
  visible: { y: 0, transition: transition(DURATION.focal) },
};

/** Cambio de pantalla: entrada corta (sin salida, para no demorar la navegación). */
export const pageEnter = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: transition(DURATION.base),
} as const;

/** Respuesta al tocar elementos interactivos grandes (tarjetas de fotógrafo, fotos). */
export const pressable = {
  whileTap: { scale: 0.985 },
  transition: transition(DURATION.fast),
} as const;
