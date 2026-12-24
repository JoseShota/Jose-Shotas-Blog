// =====================================================================
//  TARJETAS PARA COMPARTIR
//  Dibuja, al construir el sitio, las imágenes de cada reseña:
//    historia    1080×1920  (Instagram / WhatsApp / Facebook Stories)
//    publicacion 1080×1350  (publicación de Instagram)
//    enlace      1200×630   (vista previa al pegar el enlace)
//  Se generan solas para cada película publicada: no hay que subir nada.
// =====================================================================
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import satori from 'satori';
import sharp from 'sharp';
import type { CollectionEntry } from 'astro:content';
import { SITE, SECTIONS, formatDate } from './i18n';
import { ratingPosition, formatRating } from './rating';

export const FORMATOS = {
  historia: { w: 1080, h: 1920 },
  publicacion: { w: 1080, h: 1350 },
  enlace: { w: 1200, h: 630 },
} as const;
export type Formato = keyof typeof FORMATOS;

export const tarjetaUrl = (id: string, formato: Formato) => `/tarjetas/cine/${id}-${formato}.jpg`;

// Mismos colores que src/styles/global.css
const C = { bg: '#111111', text: '#dddddd', accent: '#8a8a8a', line: '#2e2e2e', tick: '#555555', hi: '#23909e' };

// ---------- Frase ----------
const MAX_FRASE = 230;

/** La frase elegida en el editor o, si está vacía, el inicio de la reseña (nunca un spoiler). */
export function fraseDe(entry: CollectionEntry<'cine'>) {
  if (entry.data.frase?.trim()) return entry.data.frase.trim();
  const texto = (entry.body ?? '')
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

// ---------- Archivos ----------
const fuente = (paquete: string, archivo: string) =>
  readFile(join(process.cwd(), 'node_modules/@fontsource', paquete, 'files', archivo));

let fuentes: Promise<any[]> | undefined;
const cargarFuentes = () => (fuentes ??= Promise.all([
  fuente('courier-prime', 'courier-prime-latin-400-normal.woff').then((data) => ({ name: 'Mono', data, weight: 400, style: 'normal' })),
  fuente('courier-prime', 'courier-prime-latin-ext-400-normal.woff').then((data) => ({ name: 'MonoExt', data, weight: 400, style: 'normal' })),
  fuente('gelasio', 'gelasio-latin-400-italic.woff').then((data) => ({ name: 'Lectura', data, weight: 400, style: 'italic' })),
  fuente('gelasio', 'gelasio-latin-ext-400-italic.woff').then((data) => ({ name: 'LecturaExt', data, weight: 400, style: 'italic' })),
]));

/** El póster que se subió en el editor, listo para incrustarse. */
async function posterDe(entry: CollectionEntry<'cine'>, w: number, h: number) {
  if (!entry.data.poster) return null;
  const dir = join(process.cwd(), 'src/assets/cine', entry.id);
  const archivo = (await readdir(dir).catch(() => [] as string[])).find((f) => /^poster\.(jpe?g|png|webp|avif)$/i.test(f));
  if (!archivo) return null;
  const jpg = await sharp(join(dir, archivo)).resize(w, h, { fit: 'cover', kernel: 'lanczos3' }).jpeg({ quality: 92 }).toBuffer();
  return `data:image/jpeg;base64,${jpg.toString('base64')}`;
}

// ---------- Piezas ----------
type Nodo = { type: string; props: Record<string, any> };
const el = (type: string, style: Record<string, any>, ...children: any[]): Nodo => {
  const hijos = children.flat().filter((c) => c !== null && c !== undefined && c !== false);
  return { type, props: { style: { display: 'flex', boxSizing: 'border-box', ...style }, children: hijos.length === 1 ? hijos[0] : hijos } };
};
const mono = { fontFamily: 'Mono, MonoExt' };

/** La misma recta con estrella del sitio. */
function recta(valor: number, ancho: number, estrella: number, numero: number) {
  const x = (ratingPosition(valor) / 100) * ancho;
  return el('div', { alignItems: 'center' },
    el('div', { position: 'relative', width: ancho, height: estrella },
      el('div', { position: 'absolute', left: 0, top: estrella / 2 - 2, width: ancho, height: 4, background: C.line }),
      el('div', { position: 'absolute', left: 0, top: estrella / 2 - 2, width: x, height: 4, background: C.hi }),
      [0, 1, 2, 3, 4].map((i) => el('div', { position: 'absolute', left: (ancho / 4) * i - (i === 4 ? 3 : i === 0 ? 0 : 1), top: estrella / 2 - 13, width: 3, height: 26, background: C.tick })),
      { type: 'svg', props: { width: estrella, height: estrella, viewBox: '0 0 24 24', style: { position: 'absolute', left: x - estrella / 2, top: 0 },
        children: { type: 'path', props: { d: 'M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z', fill: C.hi, stroke: C.bg, 'stroke-width': 1.2 } } } },
    ),
    el('div', { marginLeft: estrella * 0.75, fontSize: numero, lineHeight: 1, color: C.text }, formatRating(valor)),
  );
}


/** Parte el título en los dos puntos y busca el tamaño más grande que quepa en ese ancho y alto. */
function ajustarTitulo(titulo: string, ancho: number, max: number, alto: number) {
  const partes = titulo.split(/(?<=:)\s+/);
  const cuenta = (tam: number) => {
    const porRenglon = Math.floor(ancho / (tam * 0.6)); // Courier: cada letra mide 0.6 del tamaño
    let total = 0;
    for (const parte of partes) {
      let largo = 0;
      total++;
      for (const palabra of parte.split(' ')) {
        if (palabra.length > porRenglon) return Infinity;
        if (largo && largo + 1 + palabra.length > porRenglon) { total++; largo = palabra.length; }
        else largo += (largo ? 1 : 0) + palabra.length;
      }
    }
    return total;
  };
  let tam = max;
  while (tam > 30 && cuenta(tam) * tam * 1.1 > alto) tam -= 2;
  return { partes, tam };
}
const tamFrase = (f: string, base: number) => Math.round(base * (f.length <= 80 ? 1 : f.length <= 150 ? 0.86 : 0.74));

// ---------- Plantillas ----------
export async function tarjeta(entry: CollectionEntry<'cine'>, formato: Formato) {
  const { w, h } = FORMATOS[formato];
  const d = entry.data;
  const frase = fraseDe(entry);
  const meta = [d.anio, d.direccion].filter(Boolean).join(' · ');
  const dominio = 'joseshota.net/cine';
  const apaisada = formato === 'enlace';
  const historia = formato === 'historia';

  const pw = apaisada ? 330 : historia ? 400 : 340;
  const poster = await posterDe(entry, pw, pw * 1.5);
  const img = poster && { type: 'img', props: { src: poster, width: pw, height: pw * 1.5, style: { border: `2px solid ${C.line}`, flexShrink: 0 } } };

  const kicker = (size: number) => el('div', { justifyContent: 'space-between', fontSize: size, letterSpacing: size * 0.06 },
    el('div', { color: C.hi }, `> ${SECTIONS.cine.es.toUpperCase()}`),
    !apaisada && el('div', { color: C.accent }, formatDate(d.vista, 'es').toUpperCase()),
  );
  const titulo = (ancho: number, max: number, alto: number) => {
    const { partes, tam } = ajustarTitulo(d.titulo, ancho, max, alto);
    return el('div', { flexDirection: 'column', width: ancho, fontSize: tam, lineHeight: 1.1, color: C.text }, partes.map((p) => el('div', {}, p)));
  };
  const datos = (size: number) => meta && el('div', { fontSize: size, color: C.accent, marginTop: size * 0.7 }, meta);
  const cita = (base: number) => frase && el('div', { borderLeft: `5px solid ${C.hi}`, paddingLeft: base * 0.7 },
    el('div', { fontFamily: 'Lectura, LecturaExt', fontStyle: 'italic', fontSize: tamFrase(frase, base), lineHeight: 1.42, color: '#e4e4e4' }, frase));

  let arbol: Nodo;
  if (apaisada) {
    arbol = el('div', { width: w, height: h, background: C.bg, padding: '56px 64px', ...mono },
      img && el('div', { marginRight: 48, alignItems: 'center' }, img),
      el('div', { flexDirection: 'column', flex: 1, justifyContent: 'space-between' },
        kicker(24),
        el('div', { flexDirection: 'column' }, titulo(poster ? 694 : 1072, poster ? 88 : 112, 210), datos(26),
          d.calificacion && el('div', { marginTop: 34 }, recta(d.calificacion, 360, 44, 54))),
        cita(poster ? 32 : 38),
      ),
    );
  } else {
    // En las historias se dejan libres las franjas que Instagram tapa con su interfaz
    const arriba = historia ? 250 : 84;
    const abajo = historia ? 330 : 84;
    const util = w - 88 * 2;
    arbol = el('div', { width: w, height: h, background: C.bg, flexDirection: 'column', justifyContent: 'space-between', padding: `${arriba}px 88px ${abajo}px`, ...mono },
      el('div', { flexDirection: 'column' },
        kicker(30),
        el('div', { height: 0, borderTop: `3px dashed ${C.line}`, marginTop: 30 }),
      ),
      poster
        ? el('div', { alignItems: 'flex-end' }, img,
            el('div', { flexDirection: 'column', flex: 1, marginLeft: 44 }, titulo(util - pw - 44, historia ? 92 : 88, pw * 1.5 - 60), datos(28)))
        : el('div', { flexDirection: 'column' }, titulo(util, historia ? 150 : 136, historia ? 480 : 360), datos(38)),
      d.calificacion && recta(d.calificacion, historia ? 640 : 600, 72, historia ? 116 : 100),
      cita(historia ? 58 : 50),
      el('div', { flexDirection: 'column' },
        el('div', { height: 0, borderTop: `3px dashed ${C.line}`, marginBottom: 30 }),
        el('div', { justifyContent: 'space-between', fontSize: 30 },
          el('div', { color: C.accent }, SITE.es.name),
          el('div', { color: C.hi }, dominio)),
      ),
    );
  }

  const svg = await satori(arbol as any, { width: w, height: h, fonts: await cargarFuentes() });
  return sharp(Buffer.from(svg)).jpeg({ quality: 90, chromaSubsampling: '4:4:4' }).toBuffer();
}
