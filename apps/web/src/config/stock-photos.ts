/**
 * Fotos de stock de RESPALDO (Licencia Unsplash / Licencia Pexels: uso comercial libre, sin
 * atribución obligatoria). El dueño pone las suyas desde el panel (Panel > Tu web); estas se usan
 * solo en los lugares que todavía no tienen fotos propias.
 * En la interfaz se marcan como "Foto ilustrativa" para no presentarlas como trabajo propio.
 */
export interface StockPhoto {
  /** URL directa (verificada). */
  src: string;
  /** Página de la foto en el banco, con su autor y licencia. */
  source: string;
  author: string;
  sport: string;
  alt: string;
  orientation: 'h' | 'v';
}

const unsplash = (id: string, w = 1600) =>
  `https://images.unsplash.com/photo-${id}?w=${String(w)}&q=78&auto=format&fit=crop`;
const pexels = (id: string, w = 1600) =>
  `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&w=${String(w)}`;

export const STOCK = {
  rugbyScrum: {
    src: unsplash('1480099225005-2513c8947aec'),
    source: 'https://unsplash.com/photos/ft7vJxwl2RY',
    author: 'Olga Guryanova',
    sport: 'Rugby',
    alt: 'Scrum de rugby a contraluz, con la luz cálida de la tarde detrás de los jugadores',
    orientation: 'h',
  },
  voley: {
    src: unsplash('1547347298-4074fc3086f0'),
    source: 'https://unsplash.com/photos/aZVpxRydiJk',
    author: 'Vince Fleming',
    sport: 'Vóley',
    alt: 'Partido de vóley femenino en un gimnasio, una jugadora salta en la red',
    orientation: 'h',
  },
  hockey: {
    src: unsplash('1734159319354-b9ead78dd441'),
    source: 'https://unsplash.com/photos/vOI7ePr8Ttc',
    author: 'Lea Panaino',
    sport: 'Hockey',
    alt: 'Partido de hockey sobre césped, jugadoras disputando la bocha',
    orientation: 'h',
  },
  futbolFestejo: {
    src: unsplash('1794843300674-efea5b72ee9e'),
    source: 'https://unsplash.com/photos/Sks9GlzsB7o',
    author: 'Sebastian Mancini',
    sport: 'Fútbol',
    alt: 'Equipo de fútbol amateur festejando un gol junto al arco',
    orientation: 'h',
  },
  running: {
    src: unsplash('1781029103015-bd978c26df57'),
    source: 'https://unsplash.com/photos/WivYzpzTJEQ',
    author: 'Miguel A Amutio',
    sport: 'Running',
    alt: 'Cientos de corredores en una maratón urbana',
    orientation: 'h',
  },
  basquet: {
    src: unsplash('1639843091936-bb5fca7b5684'),
    source: 'https://unsplash.com/photos/JB41zA4movk',
    author: 'James Lee',
    sport: 'Básquet',
    alt: 'Grupo jugando un partido de básquet en una cancha al aire libre',
    orientation: 'h',
  },
  futbolNoche: {
    src: unsplash('1431324155629-1a6deb1dec8d'),
    source: 'https://unsplash.com/photos/8-s5QuUBtyM',
    author: 'Abigail Keenan',
    sport: 'Fútbol',
    alt: 'Partido de fútbol amateur de noche bajo los reflectores',
    orientation: 'h',
  },
  rugbyLanzamiento: {
    src: unsplash('1779488388336-8b54e9284b02', 1200),
    source: 'https://unsplash.com/photos/-1hKGsahITk',
    author: 'Jonathan Borba',
    sport: 'Rugby',
    alt: 'Jugador de rugby lanzando la pelota en un line',
    orientation: 'v',
  },
  fotografoCancha: {
    src: pexels('35571136', 1400),
    source:
      'https://www.pexels.com/photo/sports-photographer-capturing-action-at-football-match-35571136/',
    author: 'Alfredo Dacosta',
    sport: 'Cobertura',
    alt: 'Fotógrafo deportivo arrodillado al costado de la cancha, con cámara y teleobjetivo',
    orientation: 'v',
  },
} as const satisfies Record<string, StockPhoto>;

/** Copias ilustrativas para completar la pared de la galería del inicio, en este orden. */
export const WALL_FILL: readonly StockPhoto[] = [
  STOCK.rugbyScrum,
  STOCK.hockey,
  STOCK.voley,
  STOCK.futbolFestejo,
  STOCK.running,
  STOCK.basquet,
];

/** Deportes que cubre el fotógrafo, con una foto ilustrativa de cada uno (sección de cobertura). */
export const SPORTS: readonly StockPhoto[] = [
  STOCK.futbolFestejo,
  STOCK.hockey,
  STOCK.rugbyScrum,
  STOCK.basquet,
  STOCK.running,
  STOCK.voley,
];

/** Foto de la sección de cobertura. */
export const COVERAGE_FILL: readonly StockPhoto[] = [STOCK.fotografoCancha];

/** Copia colgada al lado de los formularios de ingreso y registro. */
export const AUTH_FILL: readonly StockPhoto[] = [STOCK.rugbyScrum];
