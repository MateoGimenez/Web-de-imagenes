import { m } from 'motion/react';
import type { ReactNode } from 'react';
import {
  DURATION,
  IN_VIEW_ONCE,
  reveal,
  revealItemAt,
  staggerDelay,
  transition,
  useEntrance,
} from '../../lib/motion';

/** Bloque que aparece (sube y se funde) la primera vez que entra en pantalla. */
export function Reveal({
  children,
  className,
  as = 'div',
}: {
  children: ReactNode;
  className?: string;
  as?: 'div' | 'section';
}) {
  const Tag = as === 'section' ? m.section : m.div;
  const initial = useEntrance();
  return (
    <Tag
      className={className}
      variants={reveal}
      initial={initial}
      whileInView="visible"
      viewport={IN_VIEW_ONCE}
    >
      {children}
    </Tag>
  );
}

/**
 * Elemento de lista que aparece solo al entrar en pantalla, escalonado según su columna
 * (`index % columns`). Cada uno observa su propia visibilidad: así funcionan las listas
 * largas en celular y los elementos que llegan después con "Ver más".
 */
export function StaggerItem({
  children,
  className,
  index,
  columns = 1,
  step = 0.08,
}: {
  children: ReactNode;
  className?: string;
  index: number;
  columns?: number;
  step?: number;
}) {
  const initial = useEntrance();
  return (
    <m.li
      className={className}
      variants={revealItemAt(staggerDelay(index % columns, step))}
      initial={initial}
      whileInView="visible"
      viewport={IN_VIEW_ONCE}
    >
      {children}
    </m.li>
  );
}

/**
 * Una copia que se descubre al entrar en pantalla (clip-path), de arriba hacia abajo (`from="top"`)
 * o de abajo hacia arriba. Observa la visibilidad en el contenedor de afuera: un elemento
 * recortado del todo no cuenta como visible para el navegador y nunca se revelaría. El recorte
 * deja margen para la sombra y, al terminar, se quita.
 */
export function Uncover({
  children,
  className,
  innerClassName,
  from = 'top',
  delay = 0,
  as = 'div',
}: {
  children: ReactNode;
  className?: string;
  innerClassName?: string;
  from?: 'top' | 'bottom';
  delay?: number;
  as?: 'div' | 'li';
}) {
  const Tag = as === 'li' ? m.li : m.div;
  const initial = useEntrance();
  const hidden = from === 'top' ? 'inset(-12% -12% 100% -12%)' : 'inset(100% -12% -12% -12%)';
  return (
    <Tag className={className} initial={initial} whileInView="visible" viewport={IN_VIEW_ONCE}>
      <m.div
        className={innerClassName}
        variants={{
          hidden: { clipPath: hidden },
          visible: {
            clipPath: 'inset(-12% -12% -12% -12%)',
            transitionEnd: { clipPath: 'none' },
            transition: transition(DURATION.focal + 0.24, delay),
          },
        }}
      >
        {children}
      </m.div>
    </Tag>
  );
}
