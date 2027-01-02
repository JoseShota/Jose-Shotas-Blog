// Hace las versiones ligeras de las portadas de la música (public/portadas/).
// Córrelo al agregar canciones o colecciones: npm run portadas
// Solo baja las que faltan; con --todas las rehace.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { portada } from '../src/lib/portadas.js';

const R2_DEV = 'https://pub-aaf3924643cd497aa862a84aa6eaadb0.r2.dev';
const MEDIA = 'https://media.joseshota.net';
const todas = process.argv.includes('--todas');
const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
const destino = (ruta) => new URL(`../public${ruta}`, import.meta.url);

// dirección de la portada -> lado de la versión grande
const portadas = new Map();
for (const lista of ['playlist', 'playlist-vol2']) {
  for (const pista of JSON.parse(leer(`src/data/${lista}.json`))) if (pista.cover) portadas.set(pista.cover, 640);
}
for (const archivo of readdirSync(new URL('../src/content/curaduria/', import.meta.url))) {
  const url = leer(`src/content/curaduria/${archivo}`).match(/^portadaUrl:\s*["']?([^"'\n]+)/m)?.[1];
  if (url) portadas.set(url, 1000); // la de la colección se ve más grande
}

mkdirSync(destino('/portadas/'), { recursive: true });
const vigentes = new Set();
const faltan = [];
for (const [url, lado] of portadas) {
  const grande = portada(url);
  const chica = portada(url, 'chica');
  vigentes.add(grande).add(chica);
  if (todas || !existsSync(destino(grande)) || !existsSync(destino(chica))) faltan.push({ url, lado, grande, chica });
}

let fallas = 0;
async function hacer({ url, lado, grande, chica }) {
  try {
    let original;
    if (url.startsWith('/')) original = readFileSync(destino(url));
    else {
      const res = await fetch(url.replace(R2_DEV, MEDIA));
      if (!res.ok) throw new Error(res.status);
      original = Buffer.from(await res.arrayBuffer());
    }
    const imagen = sharp(original).rotate();
    const [g, c] = await Promise.all([
      imagen.clone().resize(lado, lado, { fit: 'outside', withoutEnlargement: true }).jpeg({ quality: 80, mozjpeg: true }).toBuffer(),
      imagen.clone().resize(192, 192, { fit: 'cover' }).webp({ quality: 78 }).toBuffer(),
    ]);
    writeFileSync(destino(grande), g);
    writeFileSync(destino(chica), c);
  } catch (e) {
    fallas++;
    console.error(`No se pudo: ${url} (${e.message})`);
  }
}
await Promise.all(Array.from({ length: 6 }, async () => { while (faltan.length) await hacer(faltan.shift()); }));

// Fuera las de canciones que ya no están
for (const archivo of readdirSync(destino('/portadas/'))) {
  if (!vigentes.has(`/portadas/${archivo}`)) rmSync(destino(`/portadas/${archivo}`));
}
console.log(`${portadas.size} portadas, ${fallas} fallas`);
if (fallas) process.exitCode = 1;
