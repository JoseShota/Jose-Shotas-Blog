// Las tres historias (1080×1920) del disco del año: el disco, lo más puesto y un disco por mes.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { nombreMes, numero, tapaDe, unidad, type Anuario, type Fila } from './escucha';
import { SITE, type Lang } from './i18n';
import { discoSvg } from './surco';
import { aJpg, C, el, FORMATOS, mono, type Nodo } from './tarjeta';

export const HISTORIAS = ['disco', 'top', 'meses'] as const;
export type Historia = (typeof HISTORIAS)[number];
export const historiaNombre = (anio: number, h: Historia, lang: Lang) => `${anio}-${h}${lang === 'en' ? '-en' : ''}.jpg`;
export const historiaUrl = (anio: number, h: Historia, lang: Lang) => `/tarjetas/musica/${historiaNombre(anio, h, lang)}`;

const { w: W, h: H } = FORMATOS.historia;
const LADO = 88, UTIL = W - LADO * 2;
const imagen = (src: string, w: number, style = {}) => ({ type: 'img', props: { src, width: w, height: w, style } });
/** La letra de las tarjetas solo tiene alfabeto latino */
const legible = (s: string) => s.replace(/[^\u0020-\u024f\u2010-\u2027\u1e00-\u1eff]/g, '').replace(/\s+/g, ' ').trim() || '…';
const recortar = (s: string, n: number) => { const l = legible(s); return l.length > n ? `${l.slice(0, n - 1).trimEnd()}…` : l; };

async function tapa(d: Fila, anio: number, lado: number): Promise<Nodo> {
  const ruta = tapaDe(d, anio);
  if (!ruta) { // sin portada: el nombre si cabe, o su inicial
    const cabe = lado > 300;
    return el('div', { width: lado, height: lado, background: '#000', border: `2px solid ${C.line}`, alignItems: cabe ? 'flex-end' : 'center', justifyContent: cabe ? 'flex-start' : 'center', padding: cabe ? 28 : 0, color: C.accent, fontSize: cabe ? 48 : lado / 2, lineHeight: 1.15 },
      cabe ? recortar(d.nombre, 40) : legible(d.nombre).slice(0, 1));
  }
  const jpg = await sharp(await readFile(join(process.cwd(), 'public', ruta))).resize(lado, lado).jpeg({ quality: 90 }).toBuffer();
  return imagen(`data:image/jpeg;base64,${jpg.toString('base64')}`, lado) as Nodo;
}

export async function historiaDelAnio(d: Anuario, historia: Historia, lang: Lang) {
  const es = lang === 'es';
  const raya = (style = {}) => el('div', { height: 0, borderTop: `3px dashed ${C.line}`, ...style });
  const hoja = (kicker: string, ...cuerpo: any[]) => el('div', { width: W, height: H, background: C.bg, flexDirection: 'column', justifyContent: 'space-between', padding: `250px ${LADO}px 330px`, ...mono },
    el('div', { flexDirection: 'column' },
      el('div', { justifyContent: 'space-between', fontSize: 30, letterSpacing: 1.8 }, el('div', { color: C.hi }, `> ${kicker}`), el('div', { color: C.accent }, String(d.anio))),
      raya({ marginTop: 30 })),
    ...cuerpo,
    el('div', { flexDirection: 'column' },
      raya({ marginBottom: 30 }),
      el('div', { justifyContent: 'space-between', fontSize: 30 }, el('div', { color: C.accent }, SITE[lang].name), el('div', { color: C.hi }, `joseshota.net/${es ? '' : 'en/'}musica/${d.anio}`))),
  );

  if (historia === 'disco') {
    const lado = UTIL, etiqueta = lado * 0.32;
    const png = await sharp(Buffer.from(discoSvg(d, lado * 1.5))).resize(lado).png().toBuffer();
    return aJpg(hoja(es ? 'MI AÑO EN VINILO' : 'MY YEAR ON VINYL',
      el('div', { position: 'relative', width: lado, height: lado },
        imagen(`data:image/png;base64,${png.toString('base64')}`, lado),
        el('div', { position: 'absolute', left: (lado - etiqueta) / 2, top: (lado - etiqueta) / 2, width: etiqueta, height: etiqueta, borderRadius: etiqueta, background: C.hi, color: C.bg, flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', padding: '34px 0 36px' },
          el('div', { fontSize: 24 }, 'Jose Shōta'),
          el('div', { width: 20, height: 20, borderRadius: 20, background: C.bg }),
          el('div', { fontSize: 46, lineHeight: 1 }, String(d.anio)))),
      el('div', { justifyContent: 'space-between' }, ([['minutos', d.minutos], ['discos', d.totalAlbumes], ['artistas', d.totalArtistas]] as const).map(([u, n]) =>
        el('div', { flexDirection: 'column' }, el('div', { fontSize: 72, lineHeight: 1, color: C.text }, numero(n, lang)), el('div', { fontSize: 32, color: C.accent, marginTop: 12 }, unidad(n, u, lang)))))), W, H);
  }

  if (historia === 'top') {
    const lista = (titulo: string, filas: Fila[]) => el('div', { flexDirection: 'column' },
      el('div', { fontSize: 28, letterSpacing: 3, color: C.hi, marginBottom: 16 }, titulo.toUpperCase()),
      filas.map((f, i) => el('div', { justifyContent: 'space-between', alignItems: 'baseline', marginTop: 10 },
        el('div', { fontSize: 40, color: C.text }, `${i + 1}  ${recortar(f.nombre, 25)}`),
        el('div', { fontSize: 30, color: C.accent }, numero(f.veces, lang)))));
    const [primero, ...otros] = d.albumes.veces;
    const grande = 430, chica = (UTIL - grande - 24 * 2) / 2;
    const tapas = await Promise.all(otros.slice(0, 4).map((o) => tapa(o, d.anio, Math.floor(chica))));
    return aJpg(hoja(es ? 'LO QUE MÁS PUSE' : 'WHAT I PLAYED MOST',
      el('div', { justifyContent: 'space-between' }, await tapa(primero, d.anio, grande),
        el('div', { flexWrap: 'wrap', width: Math.floor(chica) * 2 + 24, justifyContent: 'space-between', alignContent: 'space-between', height: grande }, tapas)),
      lista(es ? 'Artistas' : 'Artists', d.artistas.veces),
      lista(es ? 'Canciones' : 'Songs', d.canciones.veces)), W, H);
  }

  const lado = 246; // tres por renglón: con cuatro renglones llenan la hoja sin tocar las rayas
  const celdas = await Promise.all(d.porMes.map(async (m) => el('div', { flexDirection: 'column', width: lado },
    await tapa(m, d.anio, lado), el('div', { fontSize: 24, color: C.accent, marginTop: 8 }, nombreMes(m.mes, lang)))));
  return aJpg(hoja(es ? 'UN DISCO POR MES' : 'ONE ALBUM A MONTH',
    el('div', { flexWrap: 'wrap', justifyContent: 'center', columnGap: 24, rowGap: 14 }, celdas)), W, H);
}
