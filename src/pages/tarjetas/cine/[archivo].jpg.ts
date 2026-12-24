// Una imagen por película, formato e idioma: /tarjetas/cine/<película>-<formato>[-en].jpg
import type { APIRoute, GetStaticPaths } from 'astro';
import { published } from '../../../lib/content';
import { LANGS } from '../../../lib/i18n';
import { FORMATOS, tarjeta, tarjetaNombre, type Formato } from '../../../lib/tarjeta';

export const prerender = true;

export const getStaticPaths = (async () => {
  const films = await published('cine');
  return films.flatMap((entry) => LANGS.flatMap((lang) =>
    (Object.keys(FORMATOS) as Formato[]).map((formato) => ({
      params: { archivo: tarjetaNombre(entry.id, formato, lang) },
      props: { entry, formato, lang },
    }))));
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) =>
  new Response(new Uint8Array(await tarjeta(props.entry, props.formato, props.lang)), { headers: { 'Content-Type': 'image/jpeg' } });
