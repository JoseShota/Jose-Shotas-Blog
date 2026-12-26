// El diario de escucha: lo escribe cada día scripts/escucha.mjs en src/data/escucha.json.
// Mientras ese archivo no exista, el sitio no muestra nada de esto.
export interface Volvi { nombre: string; artista?: string; dias: number; portada?: string | null }
export interface Periodo {
  escuchadas: number;
  dias: number;
  totalArtistas: number;
  totalAlbumes: number;
  ritmo: [string, number][];
  albumes: Volvi[];
  artistas: Volvi[];
  canciones: Volvi[];
}
export interface Diario {
  ultima: { cancion: string; artista: string; dia: string };
  mes: Periodo;
  anio: Periodo;
}

const archivos = import.meta.glob<Diario>('../data/escucha.json', { eager: true, import: 'default' });
export const diario: Diario | null = Object.values(archivos)[0] ?? null;
export const LASTFM = 'https://www.last.fm/user/Jose_Shota';
