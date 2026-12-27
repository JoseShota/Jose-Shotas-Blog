// Textos de la interfaz y rutas en ambos idiomas.
// El contenido (escritos, reseñas…) vive en el idioma en que fue escrito;
// la interfaz se traduce completa.
export type Lang = 'es' | 'en';
export const LANGS: Lang[] = ['es', 'en'];

export const SITE = {
  es: { name: 'Nuestra Cueva Virtual', by: 'por Jose Shōta' },
  en: { name: 'Our Virtual Cave', by: 'by Jose Shōta' },
};

export const SECTIONS = {
  lobby: { path: '/', es: 'Lobby', en: 'Lobby' },
  bitacora: { path: '/bitacora', es: 'Bitácora', en: 'Logbook' },
  musica: { path: '/musica', es: 'Curaduría', en: 'Curation' },
  videos: { path: '/videos', es: 'Museo', en: 'Museum' },
  cine: { path: '/cine', es: 'Cinemateca', en: 'Cinematheque' },
  libros: { path: '/libros', es: 'Biblioteca', en: 'Library' },
  estudio: { path: '/estudio', es: 'Estudio', en: 'Study' },
  recomendaciones: { path: '/recomendaciones', es: 'Recomendaciones', en: 'Recs' },
  sobre: { path: '/sobre', es: 'Sobre la cueva', en: 'About the cave' },
} as const;
export type SectionKey = keyof typeof SECTIONS;

export const NAV_GROUPS: { es: string; en: string; items: SectionKey[] }[] = [
  { es: '', en: '', items: ['lobby'] },
  { es: 'escritos', en: 'writings', items: ['bitacora'] },
  { es: 'archivo', en: 'archive', items: ['musica', 'videos'] },
  { es: 'registros', en: 'records', items: ['cine', 'libros', 'estudio', 'recomendaciones'] },
  { es: '', en: '', items: ['sobre'] },
];

/** Prefija una ruta con el idioma: '/cine' -> '/en/cine' */
export function localize(path: string, lang: Lang) {
  if (lang === 'es') return path;
  return path === '/' ? '/en/' : `/en${path}`;
}

/** Quita el prefijo de idioma: '/en/cine/' -> '/cine' */
export function unlocalize(pathname: string) {
  const p = pathname.replace(/^\/en(?=\/|$)/, '') || '/';
  return p.length > 1 ? p.replace(/\/$/, '') : p;
}

export function formatDate(date: Date | null | undefined, lang: Lang, opts: Intl.DateTimeFormatOptions = {}) {
  if (!date) return '';
  return date.toLocaleDateString(lang === 'es' ? 'es-ES' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
    ...opts,
  });
}

export const LANG_TAG: Record<string, { es: string; en: string }> = {
  es: { es: 'ES', en: 'ES' },
  en: { es: 'EN', en: 'EN' },
  mix: { es: 'ES/EN', en: 'ES/EN' },
};

export const ui = {
  es: {
    menu: 'Menú',
    skip: 'Saltar al contenido',
    footer: 'Sin anuncios · sin rastreadores',
    readingTime: (m: number) => `${m} min de lectura`,
    empty: 'Esta sala todavía está vacía. Vuelve pronto.',
    back: 'Volver',
    viewAll: 'Ver todo',
    // Lobby
    status: 'ESTADO_DEL_SISTEMA',
    online: 'EN LÍNEA',
    lastUpdate: 'ÚLTIMA_ACTUALIZACIÓN',
    location: 'UBICACIÓN',
    nowReading: 'LEYENDO_AHORA',
    lastFilm: 'ÚLTIMA_PELÍCULA',
    studying: 'ESTUDIANDO',
    lastEntry: 'ÚLTIMA_ENTRADA',
    lastListen: 'ÚLTIMA_ESCUCHA',
    nowPlaying: 'SONANDO',
    nothing: '—',
    // Bitácora
    bitacoraIntro: 'Diario y acervo de pensamientos, escritos, ideas y poemas.',
    moods: { archivo: 'archivo', brillo: 'brillo', sombra: 'sombra', glitch: 'glitch' },
    translationAvailable: 'También disponible en español',
    // Cine
    cineIntro: 'Películas vistas y calificadas.',
    directedBy: 'Dirección',
    watched: 'Vista el',
    sortBy: 'Ordenar',
    sortRecent: 'recientes',
    sortRating: 'calificación',
    sortYear: 'año',
    // Libros
    librosIntro: 'Libros que leo, terminé, dejé o quiero leer.',
    bookStatus: { leyendo: 'Leyendo', terminado: 'Terminados', abandonado: 'Abandonados', 'por-leer': 'Por leer' },
    quotes: 'Citas',
    page: 'p.',
    // Estudio
    estudioIntro: 'Lo que estoy aprendiendo, con mis apuntes y recursos.',
    studyStatus: { explorando: 'Explorando', 'en-curso': 'En curso', dominado: 'Dominado', pausa: 'En pausa' },
    resources: 'Recursos',
    since: 'desde',
    // Recs
    recsIntro: 'Cosas que te recomiendo, con sus porqués.',
    recKinds: { musica: 'Música', cine: 'Cine', libro: 'Libro', lugar: 'Lugar', web: 'Web', objeto: 'Objeto', otro: 'Otro' },
    all: 'Todo',
    visit: 'Visitar',
    // Sobre
    rightsTitle: 'Derechos y retiro de contenido',
    rightsMusic:
      'Lo que suena y se ve en esta cueva lo comparto porque lo aprecio, no para venderlo ni para reemplazar las obras originales. Cada pista lleva su crédito y, cuando existe, un enlace a las páginas oficiales del artista. Si algo te gusta, apóyalo allá: compra el disco, ve al concierto, sigue a quien lo hizo.',
    rightsBody:
      'Si eres titular de los derechos de alguna obra y prefieres que no esté aquí, escríbeme. Dime qué obra es, dónde aparece y cuál es tu relación con ella. La retiraré en un plazo máximo de 48 horas, sin discusión.',
    contact: 'Contacto',
    noCommercial: 'Este sitio no tiene anuncios, no vende nada y no me genera ingresos.',
    // 404
    notFoundTitle: 'Página no encontrada',
    notFoundBody: 'Esta parte de la cueva no existe.',
    goLobby: 'Volver al lobby',
  },
  en: {
    menu: 'Menu',
    skip: 'Skip to content',
    footer: 'No ads · no trackers',
    readingTime: (m: number) => `${m} min read`,
    empty: 'This room is still empty. Come back soon.',
    back: 'Back',
    viewAll: 'View all',
    status: 'SYSTEM_STATUS',
    online: 'ONLINE',
    lastUpdate: 'LAST_UPDATE',
    location: 'LOCATION',
    nowReading: 'NOW_READING',
    lastFilm: 'LAST_FILM',
    studying: 'STUDYING',
    lastEntry: 'LAST_ENTRY',
    lastListen: 'LAST_LISTEN',
    nowPlaying: 'NOW_PLAYING',
    nothing: '—',
    bitacoraIntro: 'A diary and collection of thoughts, writings, ideas and poems.',
    moods: { archivo: 'archive', brillo: 'glow', sombra: 'shadow', glitch: 'glitch' },
    translationAvailable: 'Also available in English',
    cineIntro: 'Films watched and rated.',
    directedBy: 'Directed by',
    watched: 'Watched on',
    sortBy: 'Sort',
    sortRecent: 'recent',
    sortRating: 'rating',
    sortYear: 'year',
    librosIntro: "Books I'm reading, finished, dropped or want to read.",
    bookStatus: { leyendo: 'Reading', terminado: 'Finished', abandonado: 'Abandoned', 'por-leer': 'To read' },
    quotes: 'Quotes',
    page: 'p.',
    estudioIntro: 'What I am learning, with my notes and resources.',
    studyStatus: { explorando: 'Exploring', 'en-curso': 'In progress', dominado: 'Mastered', pausa: 'Paused' },
    resources: 'Resources',
    since: 'since',
    recsIntro: 'Things I recommend to you, and why.',
    recKinds: { musica: 'Music', cine: 'Film', libro: 'Book', lugar: 'Place', web: 'Web', objeto: 'Object', otro: 'Other' },
    all: 'All',
    visit: 'Visit',
    rightsTitle: 'Rights and takedown',
    rightsMusic:
      'What plays and shows in this cave I share because I appreciate it, not to sell it or to replace the original works. Every track carries its credit and, when available, a link to the artist\'s official pages. If you like something, support it there: buy the record, go to the show, follow the people who made it.',
    rightsBody:
      'If you hold the rights to any work here and would rather it not be in this cave, write to me. Tell me which work it is, where it appears and how you are connected to it. I will remove it within 48 hours, no questions asked.',
    contact: 'Contact',
    noCommercial: 'This site has no ads, sells nothing and makes me no money.',
    notFoundTitle: 'Page not found',
    notFoundBody: "This part of the cave doesn't exist.",
    goLobby: 'Back to the lobby',
  },
};

/** Minutos de lectura aproximados a partir del texto crudo */
export function readingMinutes(body: string | undefined) {
  const words = (body || '').replace(/\{%[^%]*%\}/g, ' ').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}
