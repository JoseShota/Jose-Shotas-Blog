// Las imágenes del CD del año:
//   /tarjetas/musica/<año>-pista.webp             (lo grabado, para que gire en la página)
//   /tarjetas/musica/<año>-cd.webp                (el CD entero, en chico)
//   /tarjetas/musica/<año>-<historia>[-en].jpg    (historias para compartir)
import type { APIRoute, GetStaticPaths } from 'astro';
import sharp from 'sharp';
import { anuarios, type Anuario } from '../../../lib/escucha';
import { LANGS, type Lang } from '../../../lib/i18n';
import { cdPng, pistaSvg } from '../../../lib/cd';
import { HISTORIAS, historiaDelAnio, historiaNombre, type Historia } from '../../../lib/historiasMusica';

export const prerender = true;

interface Props { disco: Anuario; cual?: 'pista' | 'cd'; historia?: Historia; lang?: Lang }

export const getStaticPaths = (() => anuarios.flatMap((disco) => [
  ...(['pista', 'cd'] as const).map((cual) => ({ params: { archivo: `${disco.anio}-${cual}.webp` }, props: { disco, cual } })),
  ...HISTORIAS.flatMap((historia) => LANGS.map((lang) => ({ params: { archivo: historiaNombre(disco.anio, historia, lang) }, props: { disco, historia, lang } }))),
])) satisfies GetStaticPaths;

export const GET: APIRoute<Props> = async ({ props: { disco, cual, historia, lang } }) => {
  const imagen = historia
    ? await historiaDelAnio(disco, historia, lang!)
    : cual === 'cd'
      ? await sharp(await cdPng(disco, 600)).resize(228).webp({ quality: 86 }).toBuffer()
      : await sharp(Buffer.from(pistaSvg(disco, 1200))).webp({ quality: 60, alphaQuality: 40 }).toBuffer();
  return new Response(new Uint8Array(imagen), { headers: { 'Content-Type': historia ? 'image/jpeg' : 'image/webp' } });
};
