// =====================================================================
//  RESEÑA COMPLETA EN HISTORIAS
//  Reparte el texto íntegro de una reseña en una o varias historias de
//  1080×1920 con estilo editorial. Se generan solas al construir el sitio:
//    - La letra se elige para usar las menos páginas posibles y llenarlas.
//    - Los spoilers van en páginas aparte, con su aviso.
//    - Los videos, fotos y audios que haya dentro del texto se omiten.
// =====================================================================
import { Markdoc } from '@astrojs/markdoc/config';
import type { CollectionEntry } from 'astro:content';
import satori from 'satori';
import { SITE, SECTIONS, formatDate, type Lang } from './i18n';
import { tituloDe, resenaEnIngles } from './cine';
import { C, FORMATOS, aJpg, cargarFuentes, el, mono, posterDe, recta, type Nodo } from './tarjeta';

type Pelicula = CollectionEntry<'cine'>;

export const resenaNombre = (id: string, pagina: number, lang: Lang) => `${id}-resena-${pagina}${lang === 'en' ? '-en' : ''}`;
export const resenaUrl = (id: string, pagina: number, lang: Lang) => `/tarjetas/cine/${resenaNombre(id, pagina, lang)}.jpg`;

// ---------- Medidas ----------
const { w: W, h: H } = FORMATOS.historia;
const MARGEN = 88;
const UTIL = W - MARGEN * 2;
// Instagram tapa con su interfaz unos 250 px arriba y 330 px abajo
const ARRIBA = 250;
const ABAJO = H - 330;
const CABEZA = 370;        // donde empieza el texto (o la portada, en la primera página)
const PIE = ABAJO - 100;   // donde termina el texto
const PORTADA = { w: 240, h: 360 };
const TEXTO_1 = CABEZA + PORTADA.h + 64;
const LETRA = { min: 44, max: 60 };
const INTERLINEA = 1.42;
const ENTRE_PARRAFOS = 0.62;
const ESPACIO = 0.25;
const CAPITULAR = 5; // tamaño de la letra inicial, que ocupa tres renglones

// ---------- Del texto de la reseña a bloques de palabras ----------
interface Trozo { texto: string; cursiva?: boolean; negrita?: boolean }
type Estilo = Omit<Trozo, 'texto'>;
/** Una palabra puede mezclar estilos: *Burning*, */
interface Palabra { trozos: Trozo[]; salto?: boolean }
interface Bloque { palabras: Palabra[]; sangria?: boolean; titulo?: boolean; spoiler?: string }

function leerBloques(cuerpo: string) {
  const bloques: Bloque[] = [];
  const agregar = (trozos: Trozo[], ctx: Partial<Bloque>) => {
    const palabras: Palabra[] = [{ trozos: [] }];
    for (const t of trozos) {
      t.texto.split(/([ \t]+|\n)/).forEach((parte) => {
        if (parte === '\n') palabras.push({ trozos: [], salto: true });
        else if (/^[ \t]+$/.test(parte)) palabras.push({ trozos: [] });
        else if (parte) palabras.at(-1)!.trozos.push({ ...t, texto: parte });
      });
    }
    const llenas = palabras.filter((p, i) => {
      if (p.trozos.length) return true;
      if (p.salto && palabras[i + 1]) palabras[i + 1].salto = true;
      return false;
    });
    if (llenas.length) bloques.push({ ...ctx, palabras: llenas });
  };
  const enLinea = (nodo: any, estilo: Estilo): Trozo[] => {
    if (nodo.type === 'text') return [{ ...estilo, texto: String(nodo.attributes.content).replace(/\n/g, ' ') }];
    if (nodo.type === 'code') return [{ ...estilo, texto: nodo.attributes.content }];
    if (nodo.type === 'softbreak') return [{ texto: ' ' }];
    if (nodo.type === 'hardbreak') return [{ texto: '\n' }];
    if (nodo.type === 'image') return [];
    const e = nodo.type === 'em' ? { ...estilo, cursiva: true } : nodo.type === 'strong' ? { ...estilo, negrita: true } : estilo;
    return nodo.children.flatMap((h: any) => enLinea(h, e));
  };
  const recorrer = (nodo: any, estilo: Estilo, ctx: Partial<Bloque>, prefijo = '') => {
    if (nodo.type === 'inline') return agregar([...(prefijo ? [{ texto: prefijo }] : []), ...enLinea(nodo, estilo)], ctx);
    if (nodo.type === 'fence') return agregar([{ ...estilo, texto: nodo.attributes.content.trim() }], ctx);
    if (nodo.type === 'heading') { estilo = { ...estilo, negrita: true }; ctx = { ...ctx, titulo: true }; }
    if (nodo.type === 'blockquote' || nodo.tag === 'Epigrafe') { estilo = { ...estilo, cursiva: true }; ctx = { ...ctx, sangria: true }; }
    if (nodo.tag === 'Spoiler') ctx = { ...ctx, spoiler: nodo.attributes.aviso || 'Spoiler' };
    if (nodo.tag === 'NotaAlMargen' && nodo.attributes.titulo) agregar([{ texto: nodo.attributes.titulo, negrita: true }], { ...ctx, titulo: true });
    if (nodo.tag === 'Terminal' && nodo.attributes.texto) agregar([{ ...estilo, texto: nodo.attributes.texto }], ctx);
    nodo.children.forEach((hijo: any, i: number) => {
      if (nodo.type === 'list') recorrer(hijo, estilo, { ...ctx, sangria: true }, nodo.attributes.ordered ? `${(nodo.attributes.start ?? 1) + i}. ` : '– ');
      else recorrer(hijo, estilo, ctx, i === 0 ? prefijo : '');
    });
    if (nodo.tag === 'Epigrafe' && nodo.attributes.autor) agregar([{ texto: `— ${nodo.attributes.autor}` }], ctx);
  };
  recorrer(Markdoc.parse(cuerpo), {}, {});
  return bloques;
}

// ---------- Medir ----------
const letra = (t: Estilo) => ({ fontFamily: 'Lectura, LecturaExt', fontStyle: t.cursiva ? 'italic' : 'normal', fontWeight: t.negrita ? 600 : 400, whiteSpace: 'pre' });
const clave = (t: Trozo) => `${t.cursiva ? 'c' : ''}${t.negrita ? 'n' : ''}|${t.texto}`;

/** Ancho real de cada trozo, en proporción al tamaño de la letra. */
async function medir(trozos: Trozo[]) {
  const unicos = [...new Map(trozos.map((t) => [clave(t), t])).values()];
  const anchos = new Map<string, number>();
  const arbol = el('div', { flexDirection: 'column', alignItems: 'flex-start', fontSize: 100 },
    unicos.map((t) => ({ ...el('div', { ...letra(t), flexShrink: 0 }, t.texto), key: clave(t) })));
  await satori(arbol as any, {
    width: 20000, height: 200 * unicos.length + 200, fonts: await cargarFuentes(),
    onNodeDetected: (n) => { if (n.key != null) anchos.set(String(n.key), n.width / 100); },
  });
  return (p: Palabra) => p.trozos.reduce((suma, t) => {
    const ancho = anchos.get(clave(t));
    if (ancho === undefined) throw new Error(`Reseña en historias: no se pudo medir "${t.texto}"`);
    return suma + ancho;
  }, 0);
}
type Medida = Awaited<ReturnType<typeof medir>>;

function renglones(palabras: Palabra[], tam: number, ancho: (renglon: number) => number, medida: Medida) {
  const lista: Palabra[][] = [];
  let usado = 0;
  for (const p of palabras) {
    const largo = medida(p) * tam;
    if (!lista.length || p.salto || usado + ESPACIO * tam + largo > ancho(lista.length - 1)) { lista.push([p]); usado = largo; }
    else { lista.at(-1)!.push(p); usado += ESPACIO * tam + largo; }
  }
  return lista;
}

// ---------- Repartir en páginas ----------
interface Parrafo { renglones: Palabra[][]; sangria: number; capitular?: { letra: string; ancho: number }; final?: boolean }
interface Pagina { parrafos: Parrafo[]; spoiler?: string }

/** Separa la primera letra para dibujarla grande, si el párrafo da para eso. */
function separarCapitular(b: Bloque | undefined) {
  const primero = b?.palabras[0]?.trozos[0];
  if (!b || b.titulo || b.sangria || b.spoiler || !primero || !/^\p{L}/u.test(primero.texto)) return null;
  const inicial = [...primero.texto][0];
  const resto = primero.texto.slice(inicial.length);
  const palabra = { trozos: [...(resto ? [{ ...primero, texto: resto }] : []), ...b.palabras[0].trozos.slice(1)] };
  return { inicial: { ...primero, texto: inicial } as Trozo, palabras: [...(palabra.trozos.length ? [palabra] : []), ...b.palabras.slice(1)] };
}

function repartir(bloques: Bloque[], tam: number, medida: Medida, cap: ReturnType<typeof separarCapitular>) {
  const alto = tam * INTERLINEA;
  const entre = tam * ENTRE_PARRAFOS;
  const paginas: Pagina[] = [];
  let libre = 0;
  const nueva = (spoiler?: string) => { paginas.push({ parrafos: [], spoiler }); libre = PIE - (paginas.length === 1 ? TEXTO_1 : CABEZA); };

  bloques.forEach((b, i) => {
    if (!paginas.length || b.spoiler !== bloques[i - 1]?.spoiler) nueva(b.spoiler);
    const sangria = b.sangria ? tam * 0.9 : 0;
    let lineas = renglones(b.palabras, tam, () => UTIL - sangria, medida);
    let capitular: Parrafo['capitular'];
    if (i === 0 && cap) {
      const ancho = medida({ trozos: [cap.inicial] }) * tam * CAPITULAR + tam * 0.22;
      const conCapitular = renglones(cap.palabras, tam, (r) => UTIL - (r < 3 ? ancho : 0), medida);
      if (conCapitular.length >= 4) { lineas = conCapitular; capitular = { letra: cap.inicial.texto, ancho }; }
    }
    while (lineas.length) {
      const pagina = paginas.at(-1)!;
      const vacia = !pagina.parrafos.length;
      const disponible = libre - (vacia ? 0 : entre);
      let caben = Math.min(lineas.length, Math.max(0, Math.floor(disponible / alto + 0.001)));
      // Sin renglones sueltos al pie o al inicio de una página, ni subtítulos separados de su texto
      if (caben < lineas.length && lineas.length - caben < 2) caben--;
      if (caben < Math.min(2, lineas.length)) caben = 0;
      if (b.titulo && bloques[i + 1] && disponible < alto * (lineas.length + 3)) caben = 0;
      if (caben <= 0) {
        if (!vacia) { nueva(b.spoiler); continue; }
        caben = Math.min(lineas.length, Math.max(1, Math.floor(disponible / alto)));
      }
      pagina.parrafos.push({ renglones: lineas.slice(0, caben), sangria, capitular });
      libre -= caben * alto + (vacia ? 0 : entre);
      lineas = lineas.slice(caben);
      capitular = undefined;
      if (lineas.length) nueva(b.spoiler);
    }
  });
  const ultimo = paginas.at(-1)?.parrafos.at(-1);
  if (ultimo) ultimo.final = true;
  return paginas;
}

async function componer(cuerpo: string, titulo: string) {
  const bloques = leerBloques(cuerpo);
  const palabrasTitulo: Palabra[] = titulo.split(/\s+/).map((texto, i, t) => ({ trozos: [{ texto }], salto: i > 0 && t[i - 1].endsWith(':') }));
  const cap = separarCapitular(bloques[0]);
  const medida = await medir([
    ...bloques.flatMap((b) => b.palabras), ...palabrasTitulo, ...(cap ? [{ trozos: [cap.inicial] }, ...cap.palabras.slice(0, 1)] : []),
  ].flatMap((p) => p.trozos));

  let tam = LETRA.min;
  let paginas = repartir(bloques, tam, medida, cap);
  // La letra más grande que no agregue páginas
  for (let t = LETRA.max; t > LETRA.min; t--) {
    const prueba = repartir(bloques, t, medida, cap);
    if (prueba.length <= paginas.length) { paginas = prueba; tam = t; break; }
  }
  return { paginas, tam, medida, palabrasTitulo };
}

const hechas = new Map<string, ReturnType<typeof componer>>();
async function composicion(entry: Pelicula, lang: Lang) {
  const traducida = lang === 'en' ? await resenaEnIngles(entry) : null;
  const cuerpo = (traducida ?? entry).body ?? '';
  const titulo = tituloDe(entry, lang);
  const llave = `${titulo}\n${cuerpo}`;
  if (!hechas.has(llave)) hechas.set(llave, componer(cuerpo, titulo));
  return hechas.get(llave)!;
}

/** Cuántas historias ocupa la reseña completa (0 si no tiene texto). */
export const paginasDe = async (entry: Pelicula, lang: Lang) => (await composicion(entry, lang)).paginas.length;

// ---------- Dibujar ----------
const dibujarPalabra = (p: Palabra, tam: number, ultima: boolean) =>
  el('div', { marginRight: ultima ? 0 : tam * ESPACIO, flexShrink: 0 }, p.trozos.map((t) => el('div', { ...letra(t), flexShrink: 0 }, t.texto)));

const flecha = (tam: number) => ({ type: 'svg', props: { width: tam * 1.5, height: tam, viewBox: '0 0 36 24', style: { marginLeft: tam * 0.4 },
  children: { type: 'path', props: { d: 'M2 12h30M23 4l9 8-9 8', fill: 'none', stroke: C.hi, 'stroke-width': 2.4 } } } });

function dibujarParrafo(p: Parrafo, i: number, tam: number) {
  const alto = tam * INTERLINEA;
  return el('div', { flexDirection: 'column', position: 'relative', marginTop: i ? tam * ENTRE_PARRAFOS : 0, paddingLeft: p.sangria },
    p.capitular && el('div', { position: 'absolute', left: -tam * 0.12, top: -tam * 0.2, ...letra({}), fontSize: tam * CAPITULAR, lineHeight: 1, color: C.hi }, p.capitular.letra),
    p.renglones.map((r, n) => el('div', { height: alto, alignItems: 'center', marginLeft: p.capitular && n < 3 ? p.capitular.ancho : 0 },
      r.map((palabra, k) => dibujarPalabra(palabra, tam, k === r.length - 1)),
      p.final && n === p.renglones.length - 1 && el('div', { width: tam * 0.3, height: tam * 0.3, marginLeft: tam * 0.35, background: C.hi, flexShrink: 0 }))));
}

export async function historiaDeResena(entry: Pelicula, pagina: number, lang: Lang) {
  const { paginas, tam, medida, palabrasTitulo } = await composicion(entry, lang);
  const { parrafos, spoiler } = paginas[pagina - 1];
  const siguiente = paginas[pagina];
  const d = entry.data;
  const primera = pagina === 1;
  const es = lang === 'es';

  const titulo = (ancho: number, max: number, alto: number) => {
    let t = max;
    let lineas = renglones(palabrasTitulo, t, () => ancho, medida);
    while (t > 34 && (lineas.length * t * 1.12 > alto || palabrasTitulo.some((p) => medida(p) * t > ancho))) {
      t -= 2;
      lineas = renglones(palabrasTitulo, t, () => ancho, medida);
    }
    return el('div', { flexDirection: 'column', fontSize: t, lineHeight: 1.12, color: '#f2f2f2' },
      lineas.map((l) => el('div', {}, l.map((p, k) => dibujarPalabra(p, t, k === l.length - 1)))));
  };

  const poster = primera ? await posterDe(entry, PORTADA.w, PORTADA.h) : null;
  const anchoTitulo = UTIL - (poster ? PORTADA.w + 44 : 0);
  const meta = [d.direccion, d.anio].filter(Boolean).join(' · ');
  const portada = primera && el('div', { position: 'absolute', left: MARGEN, top: CABEZA, width: UTIL, height: PORTADA.h },
    poster && { type: 'img', props: { src: poster, width: PORTADA.w, height: PORTADA.h, style: { marginRight: 44, flexShrink: 0 } } },
    el('div', { flexDirection: 'column', justifyContent: 'space-between', width: anchoTitulo, height: PORTADA.h },
      el('div', { flexDirection: 'column' },
        titulo(anchoTitulo, poster ? 88 : 120, 206),
        meta && el('div', { fontSize: Math.min(28, anchoTitulo / (meta.length * 0.61)), color: C.accent, marginTop: 20 }, meta)),
      d.calificacion && recta(d.calificacion, anchoTitulo - 200, 48, 66)));

  const cabeza = el('div', { position: 'absolute', left: MARGEN, top: ARRIBA, width: UTIL, flexDirection: 'column' },
    el('div', { justifyContent: 'space-between', alignItems: 'center', height: 44, fontSize: 30 },
      primera
        ? el('div', { color: C.hi, letterSpacing: 1.8 }, `> ${SECTIONS.cine[lang].toUpperCase()}`)
        : el('div', { ...letra({ cursiva: true }), fontSize: 36, color: C.accent, width: UTIL - 130 },
            el('div', { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, tituloDe(entry, lang))),
      paginas.length > 1
        ? el('div', { color: C.accent }, `${pagina}/${paginas.length}`)
        : el('div', { color: C.accent, letterSpacing: 1.8 }, formatDate(d.vista, lang).toUpperCase())),
    el('div', { height: 2, background: spoiler ? C.aviso : C.line, marginTop: 20 }));

  // El aviso de spoiler va sobre la raya, fuera del espacio del texto
  const aviso = spoiler && el('div', { position: 'absolute', left: MARGEN, top: ARRIBA - 48, width: UTIL, fontSize: 28, color: C.aviso },
    el('div', { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: UTIL }, /spoiler/i.test(spoiler) ? spoiler : `SPOILER · ${spoiler}`));

  const pie = el('div', { position: 'absolute', left: MARGEN, top: ABAJO - 62, width: UTIL, flexDirection: 'column' },
    el('div', { height: 2, background: C.line, marginBottom: 24 }),
    el('div', { justifyContent: 'space-between', alignItems: 'center', fontSize: 30 },
      el('div', { color: C.accent }, siguiente ? (es ? 'joseshota.net/cine' : 'joseshota.net/en/cine') : SITE[lang].name),
      siguiente
        ? el('div', { alignItems: 'center', color: C.hi },
            siguiente.spoiler && !spoiler ? (es ? 'sigue con spoilers' : 'spoilers ahead') : (es ? 'sigue' : 'continues'), flecha(26))
        : el('div', { color: C.hi }, es ? 'joseshota.net/cine' : 'joseshota.net/en/cine')));

  const texto = el('div', { position: 'absolute', left: MARGEN, top: primera ? TEXTO_1 : CABEZA, width: UTIL, flexDirection: 'column',
    ...letra({}), fontSize: tam, lineHeight: INTERLINEA, color: '#e4e4e4' }, parrafos.map((p, i) => dibujarParrafo(p, i, tam)));

  const arbol: Nodo = el('div', { position: 'relative', width: W, height: H, background: C.bg, ...mono }, cabeza, aviso, portada, texto, pie);
  return aJpg(arbol, W, H);
}
