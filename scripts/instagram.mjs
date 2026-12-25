// Trae las últimas publicaciones de Instagram al Museo.
// La corre sola la tarea .github/workflows/instagram.yml; no hace falta correrla a mano.
//
//   INSTAGRAM_TOKEN   permiso de la cuenta (secreto de GitHub). Solo puede leer.
//   TOKEN_RENOVADO    archivo donde se guarda, cifrado, el permiso renovado.
//
// Meta da dos clases de permiso, y aquí sirven las dos:
//   EAA…  el de las apps nuevas ("Unified login"). No se renueva desde aquí.
//   IG…   el de las apps anteriores. Dura 60 días y se renueva en cada corrida.
//
// Cada publicación queda como un archivo del sitio, con sus fotos; las que se
// borran de Instagram, o ya no están entre las últimas, se quitan.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { colorDominante } from '../src/lib/color.mjs';

const CUENTA = 'eljosepromedio';
const VERSION = 'v26.0';
const CUANTAS = 12; // más alargan el pasillo y lo hacen pesado
const FOTOS_POR_ALBUM = 10;
const TEXTOS = 'src/content/instagram';
const FOTOS = 'src/assets/instagram';
const guardado = process.env.TOKEN_RENOVADO;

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
const lista = (fields) => pedir(`/${VERSION}/${cuenta}/media`, { fields, limit: String(CUANTAS) });
const { data } = await lista(`${CAMPOS},alt_text`).catch(() => lista(CAMPOS));

const imagenDe = (m) => (m.media_type === 'VIDEO' ? m.thumbnail_url : m.media_url);
const publicaciones = (data ?? []).slice(0, CUANTAS).map((m) => ({
  id: m.id,
  tipo: m.media_type === 'VIDEO' ? 'reel' : m.media_type === 'CAROUSEL_ALBUM' ? 'album' : 'foto',
  fecha: m.timestamp,
  enlace: m.permalink,
  texto: m.caption ?? '',
  alt: m.alt_text ?? '',
  urls: (m.children?.data?.length ? m.children.data : [m]).map(imagenDe).filter(Boolean).slice(0, FOTOS_POR_ALBUM),
})).filter((p) => /^\d+$/.test(p.id) && p.enlace && p.urls.length);

if (!publicaciones.length) {
  console.log('Instagram no devolvió publicaciones. Dejo el Museo como está.');
  process.exit(0);
}

await mkdir(TEXTOS, { recursive: true });
let nuevas = 0;
for (const p of publicaciones) {
  const archivo = join(TEXTOS, `${p.id}.yaml`), carpeta = join(FOTOS, p.id);
  const actual = existsSync(archivo) ? await readFile(archivo, 'utf8') : '';
  // las fotos de una publicación no cambian: solo se bajan la primera vez
  let color = actual.match(/^color: (.+)$/m)?.[1];
  let n = existsSync(carpeta) ? (await readdir(carpeta)).length : 0;
  if (!color || n !== p.urls.length) {
    await rm(carpeta, { recursive: true, force: true });
    await mkdir(carpeta, { recursive: true });
    n = 0;
    for (const url of p.urls) {
      const r = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (!r.ok) throw new ErrorDeInstagram(`No se pudo bajar una foto de ${p.enlace} (${r.status})`);
      const foto = await sharp(Buffer.from(await r.arrayBuffer())).rotate().resize(1440, 1800, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
      await writeFile(join(carpeta, `${++n}.jpg`), foto);
      if (n === 1) color = JSON.stringify(await colorDominante(foto));
    }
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
    'imagenes:',
    ...Array.from({ length: n }, (_, i) => `  - ../../assets/instagram/${p.id}/${i + 1}.jpg`),
    '',
  ].join('\n');
  if (texto !== actual) await writeFile(archivo, texto);
}

const vigentes = new Set(publicaciones.map((p) => p.id));
for (const f of await readdir(TEXTOS)) {
  const id = f.replace(/\.yaml$/, '');
  if (!f.endsWith('.yaml') || vigentes.has(id)) continue;
  await rm(join(TEXTOS, f));
  await rm(join(FOTOS, id), { recursive: true, force: true });
}
console.log(`@${username}: ${publicaciones.length} publicaciones en el Museo, ${nuevas} nuevas.`);
