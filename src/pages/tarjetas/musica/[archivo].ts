// Las imágenes del disco del año:
//   /tarjetas/musica/<año>-surco[-chico].webp     (el disco)
//   /tarjetas/musica/<año>-<historia>[-en].jpg    (historias para compartir)
import type { APIRoute, GetStaticPaths } from 'astro';
import sharp from 'sharp';
import { anuarios, type Anuario } from '../../../lib/escucha';
import { LANGS, type Lang } from '../../../lib/i18n';
import { discoSvg } from '../../../lib/surco';
import { HISTORIAS, historiaDelAnio, historiaNombre, type Historia } from '../../../lib/historiasMusica';

export const prerender = true;

interface Props { disco: Anuario; lado?: number; historia?: Historia; lang?: Lang }

export const getStaticPaths = (() => anuarios.flatMap((disco) => [
  { params: { archivo: `${disco.anio}-surco.webp` }, props: { disco, lado: 1200 } },
  { params: { archivo: `${disco.anio}-surco-chico.webp` }, props: { disco, lado: 228 } },
  ...HISTORIAS.flatMap((historia) => LANGS.map((lang) => ({ params: { archivo: historiaNombre(disco.anio, historia, lang) }, props: { disco, historia, lang } }))),
])) satisfies GetStaticPaths;

export const GET: APIRoute<Props> = async ({ props: { disco, lado, historia, lang } }) => {
  const imagen = historia
    ? await historiaDelAnio(disco, historia, lang!)
    : await sharp(Buffer.from(discoSvg(disco, 1200))).resize(lado).webp({ quality: 82 }).toBuffer();
  return new Response(new Uint8Array(imagen), { headers: { 'Content-Type': historia ? 'image/jpeg' : 'image/webp' } });
};
