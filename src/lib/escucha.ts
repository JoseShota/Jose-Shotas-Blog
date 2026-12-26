// El diario de escucha y el disco del año. Los escribe cada día scripts/escucha.mjs en src/data/.
// Mientras esos archivos no existan, el sitio no muestra nada de esto.
import { formatDate, type Lang } from './i18n';

export const MEDIDAS = ['veces', 'dias', 'minutos'] as const;
export type Medida = (typeof MEDIDAS)[number];
type Cuentas = Record<Medida, number>;
export interface Fila extends Cuentas { nombre: string; artista?: string; portada?: string | null }
type Tops = Record<Medida, Fila[]>;

export interface Periodo extends Cuentas {
  totalArtistas: number;
  totalAlbumes: number;
  ritmo: [columna: string, veces: number, dias: number, minutos: number][];
  albumes: Tops;
  artistas: Tops;
  canciones: Tops;
}
export interface Diario {
  ultima: { cancion: string; artista: string; dia: string };
  mes: Periodo;
  anio: Periodo;
}
export interface Anuario extends Cuentas {
  anio: number;
  hasta: string;
  cerrado: boolean; // el año ya terminó y el disco no cambia más
  totalArtistas: number;
  totalAlbumes: number;
  totalCanciones: number;
  /** Un carácter por hora del año, en base 36: cuántas canciones sonaron */
  surco: string;
  porMes: (Fila & { mes: string })[];
  albumes: Tops;
  artistas: Tops;
  canciones: Tops;
  enteros: { vueltas: number; discos: number; lista: (Fila & { vueltas: number })[] } | null;
  bucle: (Fila & { dia: string; vueltas: number }) | null;
  repeticiones: { total: number; nombre: string; artista: string; veces: number } | null;
  epocas: { total: number; anios: [number, number][]; primera: { nombre: string; artista: string; anio: number } } | null;
  paises: { codigo: string; artistas: number; veces: number; artista: string }[] | null;
  joyas: { nombre: string; veces: number; dias: number; oyentes: number }[] | null;
  racha: { dias: number; desde: string; hasta: string };
  hora: number;
  mayor: { dia: string; veces: number; minutos: number };
}

const diarios = import.meta.glob<Diario>('../data/escucha.json', { eager: true, import: 'default' });
export const diario: Diario | null = Object.values(diarios)[0] ?? null;

const discos = import.meta.glob<Anuario>('../data/anuario/*.json', { eager: true, import: 'default' });
/** Un disco por año, del más nuevo al más viejo */
export const anuarios: Anuario[] = Object.values(discos).sort((a, b) => b.anio - a.anio);
export const tapaDe = (d: { portada?: string | null }, anio?: number) => d.portada ? `/escucha/${anio ? `${anio}/` : ''}${d.portada}` : null;

export const LASTFM = 'https://www.last.fm/user/Jose_Shota';

// ---------- Cómo se dicen las cuentas ----------
const UNIDADES = {
  es: { veces: ['reproducción', 'reproducciones'], dias: ['día', 'días'], minutos: ['minuto', 'minutos'], artistas: ['artista', 'artistas'], discos: ['disco', 'discos'], canciones: ['canción', 'canciones'], horas: ['hora', 'horas'], vueltas: ['vuelta', 'vueltas'], personas: ['persona', 'personas'], paises: ['país', 'países'], conMusica: ['día con música', 'días con música'] },
  en: { veces: ['play', 'plays'], dias: ['day', 'days'], minutos: ['minute', 'minutes'], artistas: ['artist', 'artists'], discos: ['album', 'albums'], canciones: ['song', 'songs'], horas: ['hour', 'hours'], vueltas: ['spin', 'spins'], personas: ['person', 'people'], paises: ['country', 'countries'], conMusica: ['day with music', 'days with music'] },
} as const;
export type Unidad = keyof (typeof UNIDADES)['es'];
export const numero = (n: number, lang: Lang) => n.toLocaleString(lang === 'es' ? 'es-MX' : 'en-US');
export const unidad = (n: number, u: Unidad, lang: Lang) => UNIDADES[lang][u][n === 1 ? 0 : 1];
/** "1,565 minutos" */
export const cuenta = (n: number, u: Unidad, lang: Lang) => `${numero(n, lang)} ${unidad(n, u, lang)}`;
export const nombreMedida = { es: { veces: 'Reproducciones', dias: 'Días', minutos: 'Minutos' }, en: { veces: 'Plays', dias: 'Days', minutos: 'Minutes' } } satisfies Record<Lang, Record<Medida, string>>;

/** "17 de junio" / "17 June" */
export const diaYMes = (dia: string, lang: Lang) => formatDate(new Date(dia), lang, { year: undefined, month: 'long' });
/** "junio" / "June", de 'AAAA-MM' */
export const nombreMes = (mes: string, lang: Lang) => formatDate(new Date(`${mes}-01`), lang, { year: undefined, day: undefined, month: 'long' });
