import { m, useReducedMotion, useScroll, useSpring } from 'motion/react';

/**
 * Filete azul que se completa con el scroll, pegado bajo el encabezado.
 * Es decorativo: la posición ya la indica la barra del navegador.
 * Con reduced motion sigue al scroll directo, sin el resorte que lo suaviza.
 */
export function ScrollProgress() {
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const smooth = useSpring(scrollYProgress, { stiffness: 260, damping: 40, restDelta: 0.001 });
  return (
    <m.div
      aria-hidden
      className="absolute inset-x-0 -bottom-[3px] h-[3px] origin-left bg-club"
      style={{ scaleX: reduced ? scrollYProgress : smooth }}
    />
  );
}
