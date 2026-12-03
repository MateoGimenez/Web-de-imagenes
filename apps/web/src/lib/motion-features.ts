import { domAnimation } from 'motion/react';

/**
 * Funciones de animación de motion que se descargan aparte (LazyMotion en main.tsx): el
 * primer render no espera este código. Alcanza con domAnimation porque no se usan
 * animaciones de layout ni arrastre.
 */
export default domAnimation;
