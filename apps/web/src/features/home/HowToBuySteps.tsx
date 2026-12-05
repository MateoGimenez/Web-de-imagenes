import {
  m,
  type MotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
} from 'motion/react';
import { useRef, useState } from 'react';
import { EASE_OUT } from '../../lib/motion';

export interface Step {
  title: string;
  text: string;
}

/** Dígitos por los que pasa cada número antes de caer en el suyo (como un contador de imprenta). */
const ROLL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/**
 * Los pasos para comprar, como un recorrido: una línea de grafito se dibuja con el scroll y,
 * cuando llega a cada paso, su número rueda por los dígitos (los números se van intercalando)
 * hasta caer en el suyo, se entinta y el texto se enfoca. Los pasos ya alcanzados quedan; volver
 * a subir no los borra.
 *
 * En celular la línea baja en vertical a la izquierda. Con "reducir movimiento", todo se pinta
 * en su estado final. Los números grandes son decorativos: la lista ordenada ya numera.
 */
export function HowToBuySteps({ steps }: { steps: Step[] }) {
  const list = useRef<HTMLOListElement>(null);
  const reduced = useReducedMotion() ?? false;
  const { scrollYProgress } = useScroll({ target: list, offset: ['start 0.85', 'end 0.6'] });
  const line = useSpring(scrollYProgress, { stiffness: 120, damping: 30, restDelta: 0.001 });
  // Cuántos pasos alcanzó la línea (nunca baja).
  const [reached, setReached] = useState(0);
  // Cada paso arranca en i / n del ancho: cae cuando la punta de la línea llega a su marca.
  useMotionValueEvent(line, 'change', (p) => {
    const next = Math.min(steps.length, Math.floor(p * steps.length + 0.98));
    setReached((current) => Math.max(current, next));
  });
  const shown = reduced ? steps.length : reached;

  return (
    <ol
      ref={list}
      className="relative mt-14 grid gap-14 pl-10 md:grid-cols-3 md:gap-10 md:pt-12 md:pl-0"
    >
      <ProgressLine progress={line} reduced={reduced} />
      {steps.map((step, i) => (
        <li key={step.title} className="relative">
          <Marker on={i < shown} />
          <RollingNumber value={i + 1} landed={i < shown} reduced={reduced} />
          <m.div
            initial={false}
            animate={
              i < shown
                ? { opacity: 1, y: 0, filter: 'blur(0px)' }
                : { opacity: 0.25, y: 16, filter: 'blur(4px)' }
            }
            transition={{ duration: 0.8, ease: EASE_OUT, delay: reduced ? 0 : 0.25 }}
          >
            <h3 className="mt-4 text-xl font-semibold">{step.title}</h3>
            <p className="mt-2 max-w-sm leading-relaxed text-ink-soft">{step.text}</p>
          </m.div>
        </li>
      ))}
    </ol>
  );
}

/** El filete que une los pasos: horizontal arriba en escritorio, vertical a la izquierda en celular. */
function ProgressLine({ progress, reduced }: { progress: MotionValue<number>; reduced: boolean }) {
  return (
    // `contents`: no ocupa un casillero de la grilla; las líneas se ubican sobre la lista.
    <span aria-hidden className="contents">
      <span className="absolute inset-x-0 top-0 hidden h-px bg-line md:block" />
      <m.span
        style={{ scaleX: reduced ? 1 : progress }}
        className="absolute inset-x-0 top-0 hidden h-px origin-left bg-ink md:block"
      />
      <span className="absolute top-2 bottom-0 left-[0.3rem] w-px bg-line md:hidden" />
      <m.span
        style={{ scaleY: reduced ? 1 : progress }}
        className="absolute top-2 bottom-0 left-[0.3rem] w-px origin-top bg-ink md:hidden"
      />
    </span>
  );
}

/** La marca del paso sobre la línea: un cuadradito que se llena cuando la línea llega. */
function Marker({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={`absolute top-2 -left-10 size-[0.7rem] border border-ink transition-colors duration-500 md:-top-12 md:left-0 md:-translate-y-1/2 ${on ? 'bg-ink' : 'bg-paper'}`}
    />
  );
}

/**
 * Número grande que rueda dentro de una ventana de una línea: pasa por 0–9 y cae en `value`,
 * mientras gana peso (Archivo variable, de fino a semipesado) y pasa de gris a tinta.
 */
function RollingNumber({
  value,
  landed,
  reduced,
}: {
  value: number;
  landed: boolean;
  reduced: boolean;
}) {
  const digits = [...ROLL, value];
  const end = digits.length - 1;
  return (
    <span
      aria-hidden
      className="block h-[1em] overflow-hidden text-[clamp(5.5rem,11vw,9rem)] leading-none tabular-nums"
    >
      <m.span
        className="flex flex-col"
        initial={false}
        animate={{
          y: landed ? `-${String(end)}em` : '0em',
          fontVariationSettings: landed ? "'wght' 600" : "'wght' 200",
          color: landed ? 'var(--color-ink)' : 'var(--color-ink-muted)',
        }}
        transition={
          reduced
            ? { duration: 0 }
            : {
                y: { duration: 1.4, ease: EASE_OUT },
                fontVariationSettings: { duration: 1.1, ease: EASE_OUT, delay: 0.3 },
                color: { duration: 0.6, ease: EASE_OUT, delay: 0.6 },
              }
        }
      >
        {digits.map((digit, i) => (
          <span key={i} className="block h-[1em]">
            {digit}
          </span>
        ))}
      </m.span>
    </span>
  );
}
