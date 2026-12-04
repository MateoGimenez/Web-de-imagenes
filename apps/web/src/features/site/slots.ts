import type { SiteImageSlot } from '@app/shared';
import {
  AUTH_FILL,
  COVERAGE_FILL,
  SPORTS,
  type StockPhoto,
  WALL_FILL,
} from '../../config/stock-photos';

export interface SlotInfo {
  title: string;
  /** Dónde aparece, en palabras del dueño. */
  where: string;
  /** Qué foto conviene (orientación, motivo). */
  hint: string;
  /** Proporción con la que se muestra en la web (clase de Tailwind). */
  aspect: string;
  /** Campo de texto que acompaña a la foto, o null si no lleva. */
  labelField: { label: string; placeholder: string; required: boolean } | null;
  /** Dónde verla en la web (null si no hay una página pública para ir directo). */
  href: string | null;
  /** Lo que se ve mientras el lugar está vacío. */
  fallback: readonly StockPhoto[];
}

/** Los lugares de la web que el dueño puede cambiar, en el orden en que aparecen. */
export const SLOT_ORDER: readonly SiteImageSlot[] = ['wall', 'coverage', 'sport', 'auth'];

export const SLOT_INFO: Record<SiteImageSlot, SlotInfo> = {
  wall: {
    title: 'Galería 3D del inicio',
    where:
      'Las copias que cuelgan en la sala que se recorre al entrar a la web. Van primero, antes de las portadas de tus eventos.',
    hint: 'Horizontales (3:2), con buena luz. Son lo primero que ve la gente.',
    aspect: 'aspect-[3/2]',
    labelField: {
      label: 'Título de la copia (opcional)',
      placeholder: 'Final del Apertura',
      required: false,
    },
    href: '/',
    fallback: WALL_FILL,
  },
  coverage: {
    title: 'Foto de cobertura',
    where: 'La foto grande al lado de “Cobertura de partidos, torneos y eventos”.',
    hint: 'Vertical (4:5). Ideal: vos trabajando al costado de la cancha.',
    aspect: 'aspect-[4/5]',
    labelField: null,
    href: '/#servicios',
    fallback: COVERAGE_FILL,
  },
  sport: {
    title: 'Deportes que cubro',
    where: 'El pasillo de copias que se desliza en el inicio, una por deporte.',
    hint: 'Horizontales (4:3). Escribí el deporte: es lo que se lee debajo de cada copia.',
    aspect: 'aspect-[4/3]',
    labelField: { label: 'Deporte', placeholder: 'Hockey', required: true },
    href: '/#servicios',
    fallback: SPORTS,
  },
  auth: {
    title: 'Foto de ingreso',
    where:
      'La copia colgada al lado de los formularios de ingreso y de registro (se ve en computadora).',
    hint: 'Horizontal (3:2).',
    aspect: 'aspect-[3/2]',
    labelField: {
      label: 'Texto de la cartela (opcional)',
      placeholder: 'Rugby · Final 2026',
      required: false,
    },
    href: null,
    fallback: AUTH_FILL,
  },
};
