// Las imágenes para compartir de cada película, en cada idioma:
//   /tarjetas/cine/<película>-<formato>[-en].jpg
//   /tarjetas/cine/<película>-resena-<página>[-en].jpg   (la reseña completa)
import type { APIRoute, GetStaticPaths } from 'astro';
import type { CollectionEntry } from 'astro:content';
import { published } from '../../../lib/content';
import { LANGS, type Lang } from '../../../lib/i18n';
import { FORMATOS, tarjeta, tarjetaNombre, type Formato } from '../../../lib/tarjeta';
import { historiaDeResena, paginasDe, resenaNombre } from '../../../lib/resena';

export const prerender = true;

interface Props { entry: CollectionEntry<'cine'>; lang: Lang; formato?: Formato; pagina?: number }

export const getStaticPaths = (async () => {
  const films = await published('cine');
  const rutas: { params: { archivo: string }; props: Props }[] = [];
  for (const entry of films) for (const lang of LANGS) {
    for (const formato of Object.keys(FORMATOS) as Formato[]) {
      rutas.push({ params: { archivo: tarjetaNombre(entry.id, formato, lang) }, props: { entry, lang, formato } });
    }
    const total = await paginasDe(entry, lang);
    for (let pagina = 1; pagina <= total; pagina++) {
      rutas.push({ params: { archivo: resenaNombre(entry.id, pagina, lang) }, props: { entry, lang, pagina } });
    }
  }
  return rutas;
}) satisfies GetStaticPaths;

export const GET: APIRoute<Props> = async ({ props: { entry, lang, formato, pagina } }) => {
  const jpg = formato ? await tarjeta(entry, formato, lang) : await historiaDeResena(entry, pagina!, lang);
  return new Response(new Uint8Array(jpg), { headers: { 'Content-Type': 'image/jpeg' } });
};
