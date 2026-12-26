// Trae al Museo las publicaciones de Instagram que Jose eligió (la lista ELEGIDAS, aquí abajo).
// La corre sola la tarea .github/workflows/instagram.yml; no hace falta correrla a mano.
//
//   INSTAGRAM_TOKEN   permiso de la cuenta (secreto de GitHub). Solo puede leer.
//   TOKEN_RENOVADO    archivo donde se guarda, cifrado, el permiso renovado.
//
// Meta da dos clases de permiso, y aquí sirven las dos:
//   EAA…  el de las apps nuevas ("Unified login"). No se renueva desde aquí.
//   IG…   el de las apps anteriores. Dura 60 días y se renueva en cada corrida.
//
// Cada publicación queda como un archivo del sitio, con sus fotos listas para la web
// (así no hay que procesarlas cada vez que se construye). Solo se bajan las que faltan,
// y las que se borran de Instagram o se quitan de la lista se quitan del sitio.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { colorDominante } from '../src/lib/color.mjs';

const CUENTA = 'eljosepromedio';
// Las fechas que Jose eligió, como se leen en el Museo (hora de Cancún): un día, o de un día a otro.
// Lo que no está en la lista no se publica, tampoco lo nuevo.
const ELEGIDAS = [
  ['2020-10-06', '2024-07-28'],
  ['2025-01-17'],
  ['2025-02-08'],
  ['2025-07-21'],
];
const VERSION = 'v26.0';
const FOTOS_POR_ALBUM = 10;
const TEXTOS = 'src/content/instagram';
const FOTOS = 'public/instagram';
const guardado = process.env.TOKEN_RENOVADO;
const correr = promisify(execFile);

const original = process.env.INSTAGRAM_TOKEN?.trim();
if (!original) {
  console.log('Todavía no hay permiso de Instagram (falta el secreto INSTAGRAM_TOKEN). No hay nada que hacer.');
  process.exit(0);
}

// ---------- Permiso ----------
const clave = createHash('sha256').update(`museo:${original}`).digest();
const cifrar = (texto) => {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', clave, iv);
  const datos = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), datos]).toString('base64');
};
const descifrar = (base64) => {
  const b = Buffer.from(base64, 'base64'), d = createDecipheriv('aes-256-gcm', clave, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
};
// Los permisos de las apps anteriores empiezan con IG y viven en otra dirección
const anterior = original.startsWith('IG');
const API = process.env.INSTAGRAM_API || (anterior ? 'https://graph.instagram.com' : 'https://graph.facebook.com');
let token = original;
if (anterior && guardado && existsSync(guardado)) {
  try { token = descifrar(await readFile(guardado, 'utf8')); } catch { /* cambió el secreto: se empieza con el nuevo */ }
}

class ErrorDeInstagram extends Error {}
// Los mensajes nunca incluyen la dirección completa, porque lleva el permiso
async function pedir(ruta, params) {
  const url = new URL(ruta, API);
  for (const [k, v] of Object.entries({ ...params, access_token: token })) url.searchParams.set(k, v);
  const r = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  const json = await r.json().catch(() => null);
  if (!r.ok || !json || json.error) throw new ErrorDeInstagram(`${ruta}: ${json?.error?.message ?? r.status}`.replaceAll(token, '***'));
  return json;
}

async function renovar() {
  try {
    const nuevo = await pedir('/refresh_access_token', { grant_type: 'ig_refresh_token' });
    if (nuevo.access_token) token = nuevo.access_token;
  } catch (e) {
    // recién creado (menos de 24 h) todavía no se puede renovar; no es un problema
    console.log(`Permiso sin renovar esta vez. ${e.message}`);
  }
}

// La cuenta que dio el permiso: { id, username }
async function buscarCuenta() {
  if (anterior) {
    const { username } = await pedir(`/${VERSION}/me`, { fields: 'user_id,username' });
    return { id: 'me', username };
  }
  const { data } = await pedir(`/${VERSION}/me/assigned_instagram_accounts`, { fields: 'id,username' });
  const cuenta = data?.find((c) => c.username === CUENTA);
  if (!cuenta) throw new ErrorDeInstagram(`El permiso no incluye la cuenta @${CUENTA}. Hay que generarlo de nuevo eligiéndola.`);
  return cuenta;
}

if (anterior) await renovar();

// ---------- Publicaciones ----------
const { id: cuenta, username } = await buscarCuenta();
if (anterior && guardado) {
  await mkdir(dirname(guardado), { recursive: true });
  await writeFile(guardado, cifrar(token));
}

const CAMPOS = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{media_type,media_url,thumbnail_url}';
const pagina = (fields, after) => pedir(`/${VERSION}/${cuenta}/media`, { fields, limit: '25', ...(after && { after }) });
const data = [];
let campos = `${CAMPOS},alt_text`, sigue;
do {
  const hoja = await pagina(campos, sigue).catch((e) => {
    if (data.length || campos === CAMPOS) throw e;
    return pagina((campos = CAMPOS)); // no todas las cuentas dan el texto alternativo
  });
  data.push(...(hoja.data ?? []));
  sigue = hoja.paging?.next && hoja.paging.cursors?.after;
} while (sigue);

const elegida = (fecha) => {
  const dia = new Date(fecha).toLocaleDateString('sv-SE', { timeZone: 'America/Cancun' }); // AAAA-MM-DD
  return ELEGIDAS.some(([desde, hasta = desde]) => desde <= dia && dia <= hasta);
};
// A veces un video llega sin portada: entonces se baja el video y se le saca un cuadro
const imagenDe = (m) => m.thumbnail_url ?? m.media_url;
const publicaciones = [...new Map(data.map((m) => [m.id, m])).values()].map((m) => ({
  id: m.id,
  tipo: m.media_type === 'VIDEO' ? 'reel' : m.media_type === 'CAROUSEL_ALBUM' ? 'album' : 'foto',
  fecha: m.timestamp,
  enlace: m.permalink,
  texto: m.caption ?? '',
  alt: m.alt_text ?? '',
  urls: (m.children?.data?.length ? m.children.data : [m]).map(imagenDe).filter(Boolean).slice(0, FOTOS_POR_ALBUM),
})).filter((p) => /^\d+$/.test(p.id) && p.enlace && p.urls.length && elegida(p.fecha));

// Instagram a veces no entrega la imagen (por ejemplo, por derechos de autor): se avisa, para no perderla en silencio
for (const m of data) {
  if (elegida(m.timestamp) && !publicaciones.some((p) => p.id === m.id)) console.log(`::warning::Instagram no dio la imagen de ${m.permalink ?? m.id} (${m.timestamp}, ${m.media_type})`);
}
if (!publicaciones.length) {
  console.log('Instagram no devolvió ninguna de las publicaciones elegidas. Dejo el Museo como está.');
  process.exit(0);
}

await mkdir(TEXTOS, { recursive: true });
let nuevas = 0;
const fallas = [];

/** El cuadro más representativo del principio de un video. */
async function cuadroDe(video) {
  const carpeta = await mkdtemp(join(tmpdir(), 'reel-'));
  const entrada = join(carpeta, 'video.mp4'), salida = join(carpeta, 'cuadro.png');
  const sacar = () => correr('ffmpeg', ['-v', 'error', '-i', entrada, '-vf', 'thumbnail=300', '-frames:v', '1', salida]);
  try {
    await writeFile(entrada, video);
    await sacar().catch(async (e) => {
      if (e.code !== 'ENOENT' || !process.env.GITHUB_ACTIONS) throw e;
      // casi nunca hace falta, así que se instala solo cuando toca
      await correr('sudo', ['apt-get', 'update', '-q']);
      await correr('sudo', ['apt-get', 'install', '-yq', '--no-install-recommends', 'ffmpeg']);
      await sacar();
    });
    return await readFile(salida);
  } finally {
    await rm(carpeta, { recursive: true, force: true });
  }
}

// La portada de un video puede venir totalmente negra
const esNegra = async (foto) => (await sharp(foto).stats()).channels.slice(0, 3).every((c) => c.max < 32);

/** Un reel horizontal trae barras negras iguales arriba y abajo: su portada cuelga sin ellas. */
async function sinBarras(foto) {
  const { data, info: { width: w, height: h } } = await sharp(foto).rotate().toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const negra = (y) => data.subarray(y * w * 3, (y + 1) * w * 3).every((v) => v < 24);
  let arriba = 0, abajo = 0;
  while (arriba < h && negra(arriba)) arriba++;
  while (abajo < h - arriba && negra(h - 1 - abajo)) abajo++;
  const alto = h - arriba - abajo - 4;
  if (alto < 1 || arriba < h * 0.05 || Math.abs(arriba - abajo) > h * 0.02) return foto;
  return sharp(foto).rotate().extract({ left: 0, top: arriba + 2, width: w, height: alto }).png().toBuffer();
}

/** Baja las fotos de una publicación. Devuelve su color y el tamaño de cada foto. */
async function bajar(p) {
  const webp = (foto, w, h, quality) => sharp(foto).rotate().resize(w, h, { fit: 'inside', withoutEnlargement: true }).webp({ quality }).toBuffer({ resolveWithObject: true });
  const bajadas = [];
  for (const url of p.urls) {
    const r = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    if (!r.ok) throw new ErrorDeInstagram(`una foto respondió ${r.status}`);
    const archivo = Buffer.from(await r.arrayBuffer());
    const bajada = r.headers.get('content-type')?.startsWith('video/') ? await cuadroDe(archivo) : archivo;
    const foto = p.tipo === 'reel' ? await sinBarras(bajada) : bajada;
    bajadas.push({ foto, negra: await esNegra(foto) });
  }
  // en un álbum, las negras van al final para que en la pared cuelgue una que se vea
  const originales = bajadas.sort((a, b) => a.negra - b.negra).map((b) => b.foto);
  const mini = (await webp(originales[0], 720, 960, 76)).data;
  const color = await colorDominante(mini);
  const carpeta = join(FOTOS, p.id), fotos = [];
  await rm(carpeta, { recursive: true, force: true });
  await mkdir(carpeta, { recursive: true });
  await writeFile(join(carpeta, 'mini.webp'), mini);
  for (const original of originales) {
    const { data, info } = await webp(original, 1080, 1440, 80);
    fotos.push([info.width, info.height]);
    await writeFile(join(carpeta, `${fotos.length}.webp`), data);
  }
  return { color: JSON.stringify(color), fotos: JSON.stringify(fotos) };
}

async function guardar(p) {
  const archivo = join(TEXTOS, `${p.id}.yaml`);
  const actual = existsSync(archivo) ? await readFile(archivo, 'utf8') : '';
  // las fotos de una publicación no cambian: solo se bajan la primera vez, o si le quitaron alguna al álbum
  let color = actual.match(/^color: (.+)$/m)?.[1], fotos = actual.match(/^fotos: (.+)$/m)?.[1];
  if (!color || !fotos || JSON.parse(fotos).length !== p.urls.length || !existsSync(join(FOTOS, p.id, 'mini.webp'))) {
    ({ color, fotos } = await bajar(p));
    nuevas++;
  }
  const texto = [
    `fecha: ${JSON.stringify(p.fecha)}`,
    `usuario: ${JSON.stringify(username)}`,
    `enlace: ${JSON.stringify(p.enlace)}`,
    `tipo: ${p.tipo}`,
    `texto: ${JSON.stringify(p.texto)}`,
    `alt: ${JSON.stringify(p.alt)}`,
    `color: ${color}`,
    `fotos: ${fotos}`,
    '',
  ].join('\n');
  if (texto !== actual) await writeFile(archivo, texto);
}
const cola = publicaciones.values();
await Promise.all(Array.from({ length: 4 }, async () => {
  // si una publicación falla, las demás siguen; esa se intenta otra vez en la próxima corrida
  for (const p of cola) await guardar(p).catch((e) => fallas.push(`${p.enlace}: ${e.message}`));
}));
for (const f of fallas) console.log(`::warning::No se pudo traer ${f}`);
if (fallas.length === publicaciones.length) throw new ErrorDeInstagram('No se pudo traer ninguna publicación.');

const vigentes = new Set(publicaciones.map((p) => p.id));
for (const f of await readdir(TEXTOS)) {
  const id = f.replace(/\.yaml$/, '');
  if (!f.endsWith('.yaml') || vigentes.has(id)) continue;
  await rm(join(TEXTOS, f));
  await rm(join(FOTOS, id), { recursive: true, force: true });
}
console.log(`@${username}: ${publicaciones.length - fallas.length} publicaciones en el Museo (de ${data.length} en la cuenta), ${nuevas} nuevas.`);
