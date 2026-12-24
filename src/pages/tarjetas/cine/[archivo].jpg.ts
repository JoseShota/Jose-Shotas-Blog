// Una imagen por película y formato: /tarjetas/cine/<película>-<formato>.jpg
import type { APIRoute, GetStaticPaths } from 'astro';
import { published } from '../../../lib/content';
import { FORMATOS, tarjeta, type Formato } from '../../../lib/tarjeta';

export const prerender = true;

export const getStaticPaths = (async () => {
  const films = await published('cine');
  return films.flatMap((entry) =>
    (Object.keys(FORMATOS) as Formato[]).map((formato) => ({ params: { archivo: `${entry.id}-${formato}` }, props: { entry, formato } })));
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) =>
  new Response(new Uint8Array(await tarjeta(props.entry, props.formato)), { headers: { 'Content-Type': 'image/jpeg' } });
