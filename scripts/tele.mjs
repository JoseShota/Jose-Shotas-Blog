// Agrega al diario la música que Jose pone en YouTube desde la tele, que no llega a su Last.fm.
// Se corre a mano con el historial que da https://takeout.google.com (YouTube → historial):
//
//   node scripts/tele.mjs "historial de reproducciones.html"
//
// Escribe src/data/tele.json, y la tarea de cada mañana lo suma a lo de ListenBrainz.
// El repositorio es público: ahí solo se guarda la música. Los demás videos no se guardan
// ni se muestran, y el archivo del historial nunca se copia aquí.
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { traer } from './escucha/fuentes.mjs';
import { diaDe, ordenarCrudas, sinRegistro } from './escucha/limpiar.mjs';
import { identificar, leerHistorial } from './escucha/youtube.mjs';

const TELE = 'src/data/tele.json', FIN = 1800; // más de media hora sin otro video: apagó la tele
const historial = leerHistorial(await readFile(process.argv[2], 'utf8'));
if (!historial.length) throw new Error('Este archivo no trae ningún video.');
const inicio = historial[0].ts, fin = historial.at(-1).ts;
const registros = await traer(inicio - 90 * 86_400); // con los meses de antes se sabe a quién escucha

const vistas = historial.map(({ ts, id, titulo, canal }, i) => {
  const puesto = (historial[i + 1]?.ts ?? Infinity) - ts;
  return { id, listened_at: ts, track_metadata: { artist_name: canal, track_name: titulo, additional_info: puesto <= FIN ? { duration_played: puesto } : {} } };
});
// Las que quitó a la mitad no cuentan, igual que en Last.fm: hay que oír media canción, o cuatro minutos
const oida = (v, segundos) => (v.track_metadata.additional_info.duration_played ?? Infinity) >= (segundos ? Math.min(segundos / 2, 240) : 90);
const sueltas = sinRegistro(vistas, registros).filter((v) => oida(v, 60));

const videos = [...new Map(sueltas.map((v) => [v.id, { id: v.id, titulo: v.track_metadata.track_name, canal: v.track_metadata.artist_name }])).values()];
const conocidas = await identificar(videos);
const nuevas = sueltas.flatMap((v) => {
  const c = conocidas.get(v.id);
  if (!oida(v, c?.segundos)) return [];
  return [{ listened_at: v.listened_at, track_metadata: { ...(c?.datos ?? v.track_metadata), additional_info: v.track_metadata.additional_info } }];
});
// Lo que no se encontró se queda solo si es de alguien que ya escucha; lo demás no es música
const musica = new Set(ordenarCrudas([...registros, ...nuevas].sort((a, b) => b.listened_at - a.listened_at)).map((e) => e.ts));
const antes = existsSync(TELE) ? JSON.parse(await readFile(TELE, 'utf8')) : [];
const todas = [...antes.filter((l) => l.listened_at < inicio || l.listened_at > fin), ...nuevas.filter((l) => musica.has(l.listened_at))]
  .sort((a, b) => b.listened_at - a.listened_at);
await writeFile(TELE, `[\n${todas.map((l) => JSON.stringify(l)).join(',\n')}\n]\n`);
console.log(`Del ${diaDe(inicio)} al ${diaDe(fin)}: ${historial.length} videos, ${sueltas.length} sin registro, ${todas.length} canciones agregadas.`);
