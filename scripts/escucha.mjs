// Trae a la Curaduría lo que Jose escucha: el diario de los últimos 12 meses.
// La corre sola la tarea .github/workflows/escucha.yml; no hace falta correrla a mano.
//
// Jose registra su música en Last.fm. Desde diciembre de 2026 Last.fm solo deja leer
// los datos con una cuenta Pro, así que se leen de ListenBrainz, que es libre y copia
// solo todo lo que llega a su Last.fm. No hace falta ninguna clave.
//
// Escribe src/data/escucha.json y las portadas en public/escucha/. Los discos, artistas
// y canciones se ordenan por los días distintos en que volvió a ellos, no por la
// cantidad de reproducciones: es la escucha lenta.
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

const CUENTA = process.env.LISTENBRAINZ_USER ?? ''; // su usuario en ListenBrainz
const API = process.env.LISTENBRAINZ_API || 'https://api.listenbrainz.org';
const PORTADAS_API = process.env.PORTADAS_API || 'https://coverartarchive.org';
const ZONA = 'America/Cancun';
const DATOS = 'src/data/escucha.json';
const PORTADAS = 'public/escucha';
const ALBUMES = 6, LISTA = 5;
const UA = 'diario-de-escucha/1.0';

const DIA = 86_400;
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
const formatoDia = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' });
/** Segundos → 'AAAA-MM-DD' en la hora de Jose */
export const diaDe = (ts) => formatoDia.format(new Date(ts * 1000));
/** 'AAAA-MM-DD' más n días */
const mover = (dia, n) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * DIA * 1000).toISOString().slice(0, 10);

// ---------- ListenBrainz ----------
/** ListenBrainz a veces se satura y responde vacío o tarde: se intenta varias veces. */
async function pedir(url, leer, intentos = 5) {
  let motivo;
  for (let i = 1; i <= intentos; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(40_000) });
      if (r.status === 404) return null;
      if (r.ok) {
        const datos = await leer(r);
        if (r.headers.get('x-ratelimit-remaining') === '0') await esperar(1000 * Number(r.headers.get('x-ratelimit-reset-in') || 5));
        return datos;
      }
      motivo = r.status;
    } catch (e) { motivo = e.message; }
    if (i < intentos) await esperar(2000 * i);
  }
  throw new Error(`${new URL(url).pathname}: ${motivo}`);
}

/** Todo lo escuchado desde `desde` (segundos), de lo más nuevo a lo más viejo */
async function traer(desde) {
  const todo = [];
  let hasta = Math.floor(Date.now() / 1000);
  for (;;) {
    const r = await pedir(`${API}/1/user/${encodeURIComponent(CUENTA)}/listens?count=1000&max_ts=${hasta}`, (x) => x.json());
    if (!r) throw new Error(`ListenBrainz no encuentra al usuario "${CUENTA}".`);
    const hoja = r.payload.listens;
    todo.push(...hoja.filter((l) => l.listened_at >= desde));
    const ultimo = hoja.at(-1)?.listened_at;
    if (!ultimo || ultimo < desde || ultimo >= hasta) return todo;
    hasta = ultimo;
  }
}

// ---------- Cuentas ----------
const EDICION = /\s*[([][^)\]]*(deluxe|remaster|edition|edici[oó]n|anniversary|aniversario|expanded|bonus)[^)\]]*[)\]]/gi;
const limpio = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
const sumar = (mapa, k, n = 1) => mapa.set(k, (mapa.get(k) ?? 0) + n);
const masUsado = (mapa) => [...mapa].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

/** De la respuesta de ListenBrainz a lo que hace falta aquí */
export function leerEscucha({ listened_at, track_metadata: m }) {
  const info = m.additional_info ?? {}, ficha = m.mbid_mapping ?? {};
  // "Röyksopp feat. Jamie Irrepressible" cuenta para Röyksopp
  const artista = ficha.artists?.[0]?.artist_credit_name || m.artist_name.split(/\s+(?:feat\.?|ft\.?|featuring)\s+/i)[0].trim();
  return {
    dia: diaDe(listened_at),
    cancion: m.track_name,
    artista,
    album: m.release_name?.trim() || null,
    portadas: [ficha.caa_release_mbid, info.lastfm_release_mbid, info.release_mbid].filter(Boolean),
  };
}

/** Agrupa por `clave` y ordena por días distintos; a igual número de días, por veces */
function ordenar(escuchas, clave, nombre) {
  const grupos = new Map();
  for (const e of escuchas) {
    const k = clave(e);
    if (!k) continue;
    const g = grupos.get(k) ?? grupos.set(k, { dias: new Set(), veces: 0, nombres: new Map(), artistas: new Map(), portadas: new Map() }).get(k);
    g.dias.add(e.dia);
    g.veces++;
    sumar(g.nombres, nombre(e));
    sumar(g.artistas, e.artista);
    for (const p of e.portadas) sumar(g.portadas, p);
  }
  return [...grupos.values()]
    .map((g) => ({ nombre: masUsado(g.nombres), artista: masUsado(g.artistas), dias: g.dias.size, veces: g.veces, portadas: [...g.portadas].sort((a, b) => b[1] - a[1]).map(([id]) => id) }))
    .sort((a, b) => b.dias - a.dias || b.veces - a.veces || a.nombre.localeCompare(b.nombre));
}

/** `ritmo`: canciones por día o por mes, del más viejo al más nuevo */
export function resumir(escuchas, columnas, columnaDe) {
  const porColumna = new Map(columnas.map((c) => [c, 0]));
  for (const e of escuchas) sumar(porColumna, columnaDe(e.dia));
  const artistas = ordenar(escuchas, (e) => limpio(e.artista), (e) => e.artista);
  const albumes = ordenar(escuchas, (e) => e.album && `${limpio(e.album.replace(EDICION, ''))}|${limpio(e.artista)}`, (e) => e.album);
  const canciones = ordenar(escuchas, (e) => `${limpio(e.cancion)}|${limpio(e.artista)}`, (e) => e.cancion);
  const fila = ({ nombre, artista, dias }) => ({ nombre, artista, dias });
  return {
    escuchadas: escuchas.length,
    dias: new Set(escuchas.map((e) => e.dia)).size,
    totalArtistas: artistas.length,
    totalAlbumes: albumes.length,
    ritmo: columnas.map((c) => [c, porColumna.get(c)]),
    albumes: albumes.slice(0, ALBUMES).map((a) => ({ ...fila(a), portadas: a.portadas })),
    artistas: artistas.slice(0, LISTA).map(({ nombre, dias }) => ({ nombre, dias })),
    canciones: canciones.slice(0, LISTA).map(fila),
  };
}

/** Los 30 días y los 12 meses que terminan en `hoy` */
export function periodos(hoy) {
  const dias = Array.from({ length: 30 }, (_, i) => mover(hoy, i - 29));
  const [a, m] = hoy.split('-').map(Number);
  const meses = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(a, m - 12 + i, 1)).toISOString().slice(0, 7));
  return { dias, meses };
}

// ---------- Portadas ----------
/** Baja la primera portada que exista. Devuelve su archivo, o null si no hay ninguna. */
async function portada(ids) {
  for (const id of ids.slice(0, 3)) {
    if (!/^[0-9a-f-]{36}$/.test(id)) continue;
    if (existsSync(`${PORTADAS}/${id}.webp`)) return `${id}.webp`;
    try {
      const imagen = await pedir(`${PORTADAS_API}/release/${id}/front-500`, async (r) => Buffer.from(await r.arrayBuffer()), 2);
      if (!imagen) continue;
      await writeFile(`${PORTADAS}/${id}.webp`, await sharp(imagen).resize(440, 440, { fit: 'cover' }).webp({ quality: 78 }).toBuffer());
      return `${id}.webp`;
    } catch (e) { console.log(`::warning::Portada sin bajar. ${e.message}`); }
  }
  return null;
}

async function principal() {
  if (!CUENTA) return console.log('Todavía no hay usuario de ListenBrainz. No hay nada que hacer.');
  const hoy = diaDe(Date.now() / 1000);
  const { dias, meses } = periodos(hoy);
  // un día de más, por la diferencia de horas; abajo se recorta exacto
  const crudas = await traer(Date.parse(`${meses[0]}-01T00:00:00Z`) / 1000 - DIA);
  const escuchas = crudas.filter((l) => l.track_metadata?.track_name && l.track_metadata?.artist_name).map(leerEscucha).filter((e) => e.dia >= `${meses[0]}-01`);
  if (!escuchas.length) return console.log('ListenBrainz todavía no tiene música de esta cuenta. Dejo todo como está.');

  const datos = {
    ultima: (({ cancion, artista, dia }) => ({ cancion, artista, dia }))(escuchas[0]),
    mes: resumir(escuchas.filter((e) => e.dia >= dias[0]), dias, (d) => d),
    anio: resumir(escuchas, meses, (d) => d.slice(0, 7)),
  };

  await mkdir(PORTADAS, { recursive: true });
  const enUso = new Set();
  for (const a of [...datos.mes.albumes, ...datos.anio.albumes]) {
    a.portada = await portada(a.portadas);
    delete a.portadas;
    if (a.portada) enUso.add(a.portada);
  }
  for (const f of await readdir(PORTADAS)) if (!enUso.has(f)) await rm(`${PORTADAS}/${f}`);

  const texto = `${JSON.stringify(datos, null, 1)}\n`;
  if (!existsSync(DATOS) || texto !== await readFile(DATOS, 'utf8')) await writeFile(DATOS, texto);
  console.log(`${escuchas.length} canciones en 12 meses, ${datos.mes.escuchadas} en los últimos 30 días, ${enUso.size} portadas.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await principal();
