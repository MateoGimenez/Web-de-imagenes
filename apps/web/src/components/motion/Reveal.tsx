import { m } from 'motion/react';
import type { ReactNode } from 'react';
import { IN_VIEW_ONCE, reveal, revealItemAt, staggerDelay, useEntrance } from '../../lib/motion';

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
