import {
  m,
  useMotionTemplate,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { type ReactNode, useRef } from 'react';

/** En pantallas chicas el desenfoque es la mitad: `filter: blur` se repinta en cada cuadro. */
const SMALL_SCREEN = '(max-width: 767px)';

/**
 * Bloque que se enfoca con el scroll: entra desenfocado, apenas transparente y más abajo, y se
 * va enfocando a medida que sube por la pantalla (como una copia que se pone en foco). Va atado
 * al scroll, no a un tiempo: si bajás despacio, se enfoca despacio. Solo va en un sentido: una
 * vez arriba no se vuelve a desenfocar al pasarla.
 *
 * `index` escalona bloques vecinos (cada uno empieza un poco más tarde). Con "reducir
 * movimiento", se pinta nítido y quieto. Sin JS el contenido queda nítido: el estado inicial
 * sale solo de los valores de motion.
 */
export function ScrollBlur({
  children,
  className,
  index = 0,
  blur = 12,
}: {
  children: ReactNode;
  className?: string;
  index?: number;
  blur?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  // Del borde de abajo de la pantalla hasta un poco arriba de la mitad; cada vecino, 5 % más tarde.
  const shift = Math.min(index, 4) * 0.05;
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: [
      [0, 1 - shift],
      [0, 0.5 - shift],
    ],
  });
  // Suaviza la rueda del mouse y el trackpad (sin rebote).
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.4 });
  const max =
    typeof window !== 'undefined' && window.matchMedia(SMALL_SCREEN).matches ? blur / 2 : blur;
  const amount = useTransform(progress, [0, 1], [max, 0]);
  const filter = useMotionTemplate`blur(${amount}px)`;
  // La opacidad llega antes que el foco: se lee como "enfocar", no como "aparecer".
  const opacity = useTransform(progress, [0, 0.7], [0.15, 1]);
  const y = useTransform(progress, [0, 1], [36, 0]);
  const scale = useTransform(progress, [0, 1], [0.97, 1]);

  if (reduced) {
    return (
      <div ref={ref} className={className}>
        {children}
      </div>
    );
  }
  return (
    <m.div ref={ref} className={className} style={{ filter, opacity, y, scale }}>
      {children}
    </m.div>
  );
}
