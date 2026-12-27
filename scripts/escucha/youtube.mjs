// Lee el historial de YouTube que da Google Takeout y le pone nombre a cada canción.
import { limpio } from './limpiar.mjs';
import { buscarCanciones, creditos, enDeezerCancion } from './fuentes.mjs';

const MESES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, sept: 9, oct: 10, nov: 11, dic: 12 };
const ZONAS = { EST: -5, EDT: -4, CST: -6, CDT: -5, MST: -7, MDT: -6, PST: -8, PDT: -7 };
const SIGNOS = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', emsp: ' ' };
const texto = (html) => html.replace(/<[^>]*>/g, ' ')
  .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (todo, n, x, s) => (n || x ? String.fromCodePoint(n ? Number(n) : parseInt(x, 16)) : SIGNOS[s] ?? todo));

/** "26 dic 2026, 8:40:57 p.m. EST" → segundos */
function fecha(s) {
  const m = s.match(/(\d{1,2}) ([a-z]+)\.? (\d{4}), (\d{1,2}):(\d\d):(\d\d)\s*([ap])\.\s?m\.\s*([A-Z]{3})?([+-]\d+)?/);
  if (!m) return null;
  const [, dia, mes, anio, h, min, seg, ap, zona, desfase] = m;
  const horas = desfase ? Number(desfase) : ZONAS[zona];
  if (!MESES[mes] || horas === undefined) throw new Error(`No entiendo esta fecha: ${m[0]}`);
  return Date.UTC(anio, MESES[mes] - 1, dia, (h % 12) + (ap === 'p' ? 12 : 0) - horas, min, seg) / 1000;
}

/** El archivo de Takeout → [{ ts, id, titulo, canal }], de lo más viejo a lo más nuevo. Los videos borrados no traen nada útil. */
export function leerHistorial(html) {
  return html.split('<div class="outer-cell').slice(1).flatMap((celda) => {
    const cuerpo = celda.match(/body-1">(.*?)<\/div>/s)?.[1] ?? '';
    const [video, canal] = [...cuerpo.matchAll(/<a href="([^"]*)">(.*?)<\/a>/gs)];
    const id = video?.[1].match(/[?&]v=([\w-]{11})/)?.[1], ts = fecha(texto(cuerpo));
    return id && canal && ts ? [{ ts, id, titulo: texto(video[2]).trim(), canal: texto(canal[2]).trim() }] : [];
  }).sort((a, b) => a.ts - b.ts);
}

const DEL_CANAL = /\s*-\s*(topic|tema)$|\s*vevo$/i;
const INVITADOS = /\s*[([]?\s*\b(?:ft|feat|featuring)\b.*$/i;
/** Los nombres con que puede estar una canción, del más exacto al más corto: [[artista, canción], ...] */
export function nombres({ titulo, canal }) {
  const dueno = canal.replace(DEL_CANAL, ''), salida = new Map();
  const agregar = (artista, cancion) => {
    for (const a of [artista, artista.replace(INVITADOS, ''), artista.split(/\s*(?:,|&|\sx\s|\sX\s)\s*/)[0]]) {
      for (const c of [cancion, cancion.replace(/\s*[([][^)\]]*[)\]]/g, ''), cancion.replace(INVITADOS, '').replace(/\s*[([].*$/, '')]) {
        const par = [a.trim(), c.replace(/["“”]/g, '').trim()];
        if (par[0] && par[1]) salida.set(limpio(par.join('|')), par);
      }
    }
  };
  // "BAD BUNNY - EoO (Visualizer) | DeBÍ TiRAR MáS FOToS": después de la barra va el disco o publicidad
  for (const t of new Set([titulo, titulo.split(/\s*(?:\||\/\/)\s*/)[0]])) {
    // "SOKO :: Let Me Adore You", "Toro y Moi "So Many Details""
    const partes = t.match(/^(.+?)\s+["“](.+?)["”]/)?.slice(1) ?? t.split(/\s*[-–—]\s+|\s+::?\s+/);
    if (partes.length > 1) {
      agregar(partes[0], partes.slice(1).join(' - '));
      agregar(partes[0], partes[1]);
      agregar(partes[1], partes[0]); // "TOMMY & PAMELA - Peso Pluma, Kenia Os"
    }
    agregar(dueno, t);
  }
  return [...salida.values()];
}

/**
 * Busca cada video por sus nombres, primero en MusicBrainz y luego en Deezer.
 * Map(id del video → { datos: como los escribiría ListenBrainz, segundos }), solo de los que encuentra.
 */
export async function identificar(videos) {
  const mapa = new Map(), mejor = new Map(); // id → { lugar, grabacion }: gana el nombre más exacto
  const pares = videos.flatMap((v) => nombres(v).map((par, lugar) => ({ id: v.id, par, lugar })));
  (await buscarCanciones(pares.map((p) => p.par))).forEach((grabacion, i) => {
    const { id, lugar } = pares[i];
    if (grabacion && !(mejor.get(id)?.lugar <= lugar)) mejor.set(id, { lugar, grabacion });
  });
  const fichas = await creditos([...mejor.values()].map((m) => m.grabacion));
  for (const v of videos) {
    const f = fichas.get(mejor.get(v.id)?.grabacion);
    if (f) mapa.set(v.id, { segundos: f.segundos, datos: { artist_name: f.ficha.artists[0].artist_credit_name, track_name: v.titulo, mbid_mapping: f.ficha } });
  }
  const faltan = videos.filter((v) => !mapa.has(v.id));
  const uno = async () => {
    for (let v = faltan.shift(); v; v = faltan.shift()) {
      const d = await enDeezerCancion(nombres(v));
      if (d) mapa.set(v.id, { segundos: d.segundos, datos: { artist_name: d.artista, track_name: d.cancion, mbid_mapping: { artists: [{ artist_credit_name: d.artista, join_phrase: '' }] } } });
    }
  };
  await Promise.all([uno(), uno(), uno()]);
  return mapa;
}
