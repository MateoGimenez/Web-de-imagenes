import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { IN_VIEW_ONCE, reveal, revealItem, stagger } from '../../lib/motion';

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
  const Tag = as === 'section' ? motion.section : motion.div;
  return (
    <Tag
      className={className}
      variants={reveal}
      initial="hidden"
      whileInView="visible"
      viewport={IN_VIEW_ONCE}
    >
      {children}
    </Tag>
  );
}

/**
 * Lista cuyos elementos aparecen escalonados al entrar en pantalla.
 * Sus hijos tienen que ser <StaggerItem>.
 */
export function StaggerList({
  children,
  className,
  step = 0.08,
  as = 'ul',
}: {
  children: ReactNode;
  className?: string;
  step?: number;
  as?: 'ul' | 'ol';
}) {
  const Tag = as === 'ol' ? motion.ol : motion.ul;
  return (
    <Tag
      className={className}
      variants={stagger(step)}
      initial="hidden"
      whileInView="visible"
      viewport={IN_VIEW_ONCE}
    >
      {children}
    </Tag>
  );
}

export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.li className={className} variants={revealItem}>
      {children}
    </motion.li>
  );
}
