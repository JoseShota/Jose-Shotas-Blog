// Título y reseña de cada película o libro en el idioma de la página.
import { getEntry, type CollectionEntry } from 'astro:content';
import type { Lang } from './i18n';

type Pelicula = CollectionEntry<'cine'>;
type Libro = CollectionEntry<'libros'>;

export const tituloDe = (e: Pelicula | Libro, lang: Lang) => (lang === 'en' && e.data.tituloEn) || e.data.titulo;

/** La traducción al inglés, si existe y no está vacía. */
export async function resenaEnIngles(e: Pelicula | Libro) {
  const en = await getEntry(e.collection === 'cine' ? 'cineEn' : 'librosEn', e.id);
  return en?.body?.trim() ? en : null;
}

const MAX_FRASE = 230;

function inicioDe(cuerpo: string) {
  const texto = cuerpo
    .replace(/{%\s*Spoiler[\s\S]*?{%\s*\/Spoiler\s*%}/g, '') // fuera spoilers
    .replace(/{%[\s\S]*?%}/g, '')                              // fuera otros bloques
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')                      // fuera imágenes
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')                   // enlaces -> texto
    .replace(/[*_`#>]/g, '')
    .replace(/\\\n/g, ' ');
  const parrafo = texto.split(/\n\s*\n/).map((p) => p.replace(/\s+/g, ' ').trim()).find(Boolean) ?? '';
  let frase = '';
  for (const oracion of parrafo.match(/[^.!?…]+[.!?…]+["»”)]*\s*|[^.!?…]+$/g) ?? []) {
    if (frase && (frase + oracion).trim().length > MAX_FRASE) break;
    frase += oracion;
    if (frase.trim().length >= 50) break;
  }
  frase = frase.trim();
  if (frase.length <= MAX_FRASE) return frase;
  return `${frase.slice(0, MAX_FRASE).replace(/[\s,;:]+\S*$/, '')}…`;
}

/** La frase elegida en el editor o, si está vacía, el inicio de la reseña (nunca un spoiler). */
export async function fraseDe(e: Pelicula, lang: Lang) {
  if (lang === 'en') {
    if (e.data.fraseEn?.trim()) return e.data.fraseEn.trim();
    const en = await resenaEnIngles(e);
    if (en) return inicioDe(en.body ?? '');
  }
  return e.data.frase?.trim() || inicioDe(e.body ?? '');
}
