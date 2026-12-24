import type { Lang } from '../i18n';

/** Lo que cuelga en el Museo: un video de YouTube o una publicación de Instagram. */
export type Pieza = {
  tipo: 'video' | 'foto';
  id: string;
  n: number;
  titulo: string;
  texto: string;
  idioma: Lang;
  imagen: string;
  enlace?: string;   // publicación original
  video?: string;    // reel de Instagram
  imagenes?: string[]; // carrusel
};
