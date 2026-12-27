// De dónde salen los datos: ListenBrainz (lo escuchado y las fichas), MusicBrainz (países y
// número de pistas), y Cover Art Archive y Deezer (portadas). Ninguna pide clave.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { EDICION, limpio } from './limpiar.mjs';

const CUENTA = process.env.LISTENBRAINZ_USER ?? 'joseshota'; // su usuario en ListenBrainz
const LISTENBRAINZ = process.env.LISTENBRAINZ_API || 'https://api.listenbrainz.org';
const NOMBRES = process.env.NOMBRES_API || 'https://labs.api.listenbrainz.org';
const MUSICBRAINZ = process.env.MUSICBRAINZ_API || 'https://musicbrainz.org';
const PORTADAS = process.env.PORTADAS_API || 'https://coverartarchive.org';
const DEEZER = process.env.DEEZER_API || 'https://api.deezer.com';
const PROPIAS = 'public/escucha/propias'; // las que se pusieron a mano
const UA = 'diario-de-escucha/1.0';

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
const partir = (lista, n) => Array.from({ length: Math.ceil(lista.length / n) }, (_, i) => lista.slice(i * n, (i + 1) * n));
const esId = (id) => /^[0-9a-f-]{36}$/.test(id);

/** Estos servicios a veces se saturan y responden vacío o tarde: se intenta varias veces. */
async function pedir(url, { leer = (r) => r.json(), intentos = 5, cuerpo, pausa = 2000 } = {}) {
  let motivo;
  for (let i = 1; i <= intentos; i++) {
    try {
      const r = await fetch(url, {
        headers: { 'User-Agent': UA, ...(cuerpo && { 'Content-Type': 'application/json' }) },
        ...(cuerpo && { method: 'POST', body: JSON.stringify(cuerpo) }),
        signal: AbortSignal.timeout(40_000),
      });
      if (r.status === 404) return null;
      if (r.ok) {
        const datos = await leer(r);
        if (r.headers.get('x-ratelimit-remaining') === '0') await esperar(1000 * Number(r.headers.get('x-ratelimit-reset-in') || 5));
        return datos;
      }
      motivo = r.status;
    } catch (e) { motivo = e.message; }
    if (i < intentos) await esperar(Math.min(pausa * i, 8000));
  }
  throw new Error(`${new URL(url).pathname}: ${motivo}`);
}

/** Todo lo escuchado desde `desde` (segundos), de lo más nuevo a lo más viejo */
export async function traer(desde) {
  const todo = [];
  let hasta = Math.floor(Date.now() / 1000);
  for (;;) {
    const r = await pedir(`${LISTENBRAINZ}/1/user/${encodeURIComponent(CUENTA)}/listens?count=1000&max_ts=${hasta}`);
    if (!r) throw new Error(`ListenBrainz no encuentra al usuario "${CUENTA}".`);
    const hoja = r.payload.listens;
    todo.push(...hoja.filter((l) => l.listened_at >= desde));
    const ultimo = hoja.at(-1)?.listened_at;
    if (!ultimo || ultimo < desde || ultimo >= hasta) return todo;
    hasta = ultimo;
  }
}

/** Lo que dura cada grabación y el año en que salió: Map(id → { segundos, anio }) */
export async function fichas(ids) {
  const mapa = new Map(), tandas = partir([...new Set(ids.filter(Boolean))], 500);
  const tanda = async () => {
    for (let t = tandas.shift(); t; t = tandas.shift()) {
      const r = await pedir(`${LISTENBRAINZ}/1/metadata/recording/`, { cuerpo: { recording_mbids: t, inc: 'release' } });
      for (const [id, { recording, release }] of Object.entries(r)) {
        mapa.set(id, { segundos: recording?.length ? recording.length / 1000 : null, anio: Number(recording?.first_release_date?.slice(0, 4) || release?.year) || null });
      }
    }
  };
  await Promise.all([tanda(), tanda(), tanda()]);
  return mapa;
}

/** Busca canciones por su nombre exacto. `pares`: [[artista, canción], ...] → [id de la grabación o null, ...] */
export async function buscarCanciones(pares) {
  const salida = pares.map(() => null), tandas = partir(pares.map((p, i) => [p, i]), 100);
  const tanda = async () => {
    for (let t = tandas.shift(); t; t = tandas.shift()) {
      const r = await pedir(`${NOMBRES}/acr-lookup/json`, { cuerpo: t.map(([[a, c]]) => ({ artist_credit_name: a, recording_name: c })) });
      for (const x of r) if (x.recording_mbid) salida[t[x.index][1]] = x.recording_mbid;
    }
  };
  await Promise.all([tanda(), tanda(), tanda(), tanda()]);
  return salida;
}

/** Quién firma cada grabación, escrito como en las escuchas de ListenBrainz, y lo que dura: Map(id → { ficha, segundos }) */
export async function creditos(ids) {
  const mapa = new Map();
  for (const t of partir([...new Set(ids)], 100)) {
    const r = await pedir(`${LISTENBRAINZ}/1/metadata/recording/`, { cuerpo: { recording_mbids: t, inc: 'artist release' } });
    for (const [id, { artist, recording, release }] of Object.entries(r)) {
      if (!artist?.artists?.length) continue;
      const ficha = {
        recording_mbid: id, recording_name: recording.name,
        release_mbid: release?.mbid, caa_release_mbid: release?.caa_release_mbid,
        artist_mbids: artist.artists.map((a) => a.artist_mbid),
        artists: artist.artists.map((a) => ({ artist_credit_name: a.name, artist_mbid: a.artist_mbid, join_phrase: a.join_phrase })),
      };
      mapa.set(id, { ficha, segundos: recording.length ? recording.length / 1000 : null });
    }
  }
  return mapa;
}

/** Lo que no está en MusicBrainz a veces sí está en Deezer. Solo si coinciden canción y artista: { artista, cancion, segundos } o null */
export async function enDeezerCancion(pares) {
  const iguales = (a, b) => limpio(a).replace(/[^\p{L}\p{N}]/gu, '') === limpio(b).replace(/[^\p{L}\p{N}]/gu, '');
  for (const [artista, cancion] of pares.slice(0, 6)) {
    const r = await pedir(`${DEEZER}/search?limit=10&q=${encodeURIComponent(`${artista} ${cancion}`)}`, { intentos: 3 });
    const suya = r?.data?.find((t) => iguales(t.artist.name, artista) && iguales(t.title_short ?? t.title, cancion));
    if (suya) return { artista: suya.artist.name, cancion: suya.title, segundos: suya.duration };
    await esperar(110); // no más de 50 consultas cada 5 segundos
  }
  return null;
}

/** Cuánta gente escucha a cada artista en ListenBrainz: Map(id → personas) */
export async function oyentes(ids) {
  const r = await pedir(`${LISTENBRAINZ}/1/popularity/artist`, { cuerpo: { artist_mbids: ids } });
  return new Map(r.filter((a) => a.total_user_count).map((a) => [a.artist_mbid, a.total_user_count]));
}

/** MusicBrainz busca de 100 en 100 y pide no pasar de una consulta por segundo */
async function buscar(que, campo, ids) {
  const todo = [];
  for (const t of partir([...new Set(ids)].filter(esId), 100)) {
    const consulta = encodeURIComponent(`${campo}:(${t.join(' OR ')})`);
    const r = await pedir(`${MUSICBRAINZ}/ws/2/${que}?fmt=json&limit=100&query=${consulta}`, { intentos: 12, pausa: 1500 });
    todo.push(...r[`${que}s`]);
    await esperar(1100);
  }
  return todo;
}

/** Cuántas pistas tiene cada disco: Map(id → pistas) */
export async function pistas(ids) {
  return new Map((await buscar('release', 'reid', ids)).map((d) => [d.id, d['track-count']]));
}

/** De qué país es cada artista: Map(id → 'MX'). Si la ficha solo dice la ciudad, sube hasta el país. */
export async function paises(ids) {
  const mapa = new Map(), lugares = new Map();
  for (const a of await buscar('artist', 'arid', ids)) {
    const lugar = (a.area ?? a['begin-area'])?.id;
    if (a.country) mapa.set(a.id, a.country);
    else if (lugar) lugares.set(a.id, lugar);
  }
  for (let nivel = 0; nivel < 5 && lugares.size; nivel++) { // ciudad → condado → estado → país
    const areas = new Map((await buscar('area', 'aid', [...lugares.values()])).map((l) => [l.id, l]));
    for (const [artista, id] of lugares) {
      const area = areas.get(id);
      const pais = area?.['iso-3166-1-codes']?.[0] ?? area?.['iso-3166-2-codes']?.[0]?.slice(0, 2);
      const arriba = area?.['relation-list']?.flatMap((l) => l.relations).find((x) => x.type === 'part of' && x.direction === 'backward')?.area.id;
      if (pais) mapa.set(artista, pais);
      if (pais || !arriba) lugares.delete(artista);
      else lugares.set(artista, arriba);
    }
  }
  return mapa;
}

/** El mismo disco en Deezer, solo si coinciden el nombre y el artista: [archivo, enlace] o null */
async function enDeezer({ nombre, artistas }) {
  const disco = limpio(nombre.replace(EDICION, ''));
  for (const artista of artistas) {
    const r = await pedir(`${DEEZER}/search/album?limit=10&q=${encodeURIComponent(`${artista} ${nombre}`)}`, { intentos: 3 });
    const suyo = r?.data?.find((d) => limpio(d.title.replace(EDICION, '')) === disco && limpio(d.artist.name) === limpio(artista));
    if (suyo) return [`deezer-${suyo.id}`, suyo.cover_xl];
  }
  return null;
}

/**
 * Baja la portada de un disco a `carpeta`. Primero la que se puso a mano, luego Cover Art Archive
 * y al final Deezer. Devuelve su archivo, o null si no está en ningún lado.
 */
export async function portada({ k, nombre, artistas, portadas }, carpeta, lado) {
  const guardar = async (archivo, imagen) => {
    await mkdir(carpeta, { recursive: true });
    await writeFile(`${carpeta}/${archivo}.webp`, await sharp(imagen).resize(lado, lado, { fit: 'cover' }).webp({ quality: 76 }).toBuffer());
    return `${archivo}.webp`;
  };
  const bajar = async (archivo, enlace) => {
    if (existsSync(`${carpeta}/${archivo}.webp`)) return `${archivo}.webp`;
    const imagen = await pedir(enlace, { leer: async (r) => Buffer.from(await r.arrayBuffer()), intentos: 2 });
    return imagen && guardar(archivo, imagen);
  };
  const propia = k.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  if (existsSync(`${PROPIAS}/${propia}.webp`)) return guardar(propia, `${PROPIAS}/${propia}.webp`);
  for (const id of portadas.filter(esId).slice(0, 3)) {
    try {
      const archivo = await bajar(id, `${PORTADAS}/release/${id}/front-500`);
      if (archivo) return archivo;
    } catch (e) { console.log(`::warning::Portada sin bajar. ${e.message}`); }
  }
  try {
    const otra = await enDeezer({ nombre, artistas });
    if (otra) return await bajar(...otra);
  } catch (e) { console.log(`::warning::Portada sin bajar. ${e.message}`); }
  console.log(`Sin portada: ${nombre}. Se puede poner a mano en ${PROPIAS}/${propia}.webp`);
  return null;
}
