import type { Lang } from '../i18n';

/** Lo que cuelga en el Museo: un video de YouTube o una publicación de Instagram. */
export type Color = [number, number, number];
export type Sala = 'videos' | 'instagram';

export type Pieza = {
  tipo: 'video' | 'foto';
  id: string;
  n: number;
  titulo: string;
  texto: string;
  idioma: Lang;
  imagen: string;
  /** Solo Instagram: la publicación original y todas sus fotos */
  enlace?: string;
  formato?: 'foto' | 'album' | 'reel';
  imagenes?: { src: string; w: number; h: number }[];
  alt?: string;
};
