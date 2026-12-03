import { motion, useScroll, useSpring } from 'motion/react';

/**
 * Filete azul que se completa con el scroll, pegado bajo el encabezado.
 * Es decorativo: la posición ya la indica la barra del navegador.
 */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 260, damping: 40, restDelta: 0.001 });
  return (
    <motion.div
      aria-hidden
      className="absolute inset-x-0 -bottom-[3px] h-[3px] origin-left bg-club"
      style={{ scaleX }}
    />
  );
}
