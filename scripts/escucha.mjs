// Trae a la Curaduría lo que Jose escucha: el diario de los últimos 12 meses y, en diciembre,
// el CD del año. La corre sola la tarea .github/workflows/escucha.yml.
//
// Jose registra su música en Last.fm. Desde diciembre de 2026 Last.fm solo deja leer
// los datos con una cuenta Pro, así que se leen de ListenBrainz, que es libre y copia
// solo todo lo que llega a su Last.fm. No hace falta ninguna clave.
// Lo que pone en YouTube desde la tele no llega ahí: se suma de src/data/tele.json (scripts/tele.mjs).
//
// Escribe src/data/escucha.json, src/data/anuario/<año>.json y las portadas en public/escucha/.
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fichas, portada, traer } from './escucha/fuentes.mjs';
import { diaDe, ordenarCrudas, sinRegistro } from './escucha/limpiar.mjs';
import { medir, periodos, resumir } from './escucha/diario.mjs';
import { anuario } from './escucha/anuario.mjs';

const DATOS = 'src/data/escucha.json', ANUARIOS = 'src/data/anuario', PORTADAS = 'public/escucha', TELE = 'src/data/tele.json';

/** Le pone su `portada` a cada disco que la busca, y borra de la carpeta las que ya no se usan */
async function ponerPortadas(discos, carpeta, lado) {
  await mkdir(carpeta, { recursive: true });
  const enUso = new Set(), vistas = new Map();
  for (const d of discos) {
    if (d.busca) {
      if (!vistas.has(d.busca.k)) vistas.set(d.busca.k, await portada(d.busca, carpeta, lado));
      d.portada = vistas.get(d.busca.k);
      delete d.busca;
    }
    if (d.portada) enUso.add(d.portada);
  }
  for (const f of await readdir(carpeta)) if (f.endsWith('.webp') && !enUso.has(f)) await rm(`${carpeta}/${f}`);
  return enUso.size;
}
async function guardar(archivo, datos) {
  const texto = `${JSON.stringify(datos, null, 1)}\n`;
  if (!existsSync(archivo) || texto !== await readFile(archivo, 'utf8')) await writeFile(archivo, texto);
}

const hoy = diaDe(Date.now() / 1000);
const [esteAnio, mes, dia] = hoy.split('-');
const { dias, meses } = periodos(hoy);
// El CD del año se graba en diciembre y se cierra la primera semana de enero
const anio = mes === '12' ? esteAnio : mes === '01' && dia <= '07' ? String(esteAnio - 1) : null;
const desde = [`${meses[0]}-01`, anio && `${anio}-01-01`].filter(Boolean).sort()[0];

// un día de más, por la diferencia de horas; abajo se recorta exacto
const desdeSegundos = Date.parse(`${desde}T00:00:00Z`) / 1000 - 86_400;
const registros = await traer(desdeSegundos);
const tele = existsSync(TELE) ? JSON.parse(await readFile(TELE, 'utf8')).filter((l) => l.listened_at >= desdeSegundos) : [];
const crudas = [...registros, ...sinRegistro(tele, registros)].sort((a, b) => b.listened_at - a.listened_at);
const limpias = ordenarCrudas(crudas);
if (!limpias.length) {
  console.log('ListenBrainz todavía no tiene música de esta cuenta. Dejo todo como está.');
  process.exit();
}
const escuchas = medir(limpias, await fichas(limpias.map((e) => e.grabacion)));

const diario = {
  ultima: (({ cancion, artista, dia }) => ({ cancion, artista, dia }))(escuchas[0]),
  mes: resumir(escuchas.filter((e) => e.dia >= dias[0]), dias, (d) => d),
  anio: resumir(escuchas.filter((e) => e.dia >= `${meses[0]}-01`), meses, (d) => d.slice(0, 7)),
};
const portadas = await ponerPortadas([diario.mes, diario.anio].flatMap((p) => Object.values(p.albumes).flat()), PORTADAS, 360);
await guardar(DATOS, diario);
console.log(`${crudas.length} registros. ${diario.anio.veces} canciones en 12 meses, ${diario.mes.veces} en los últimos 30 días, ${portadas} portadas.`);

const delAnio = anio ? escuchas.filter((e) => e.dia.startsWith(anio)) : [];
if (delAnio.length) {
  await mkdir(ANUARIOS, { recursive: true });
  const archivo = `${ANUARIOS}/${anio}.json`;
  const antes = existsSync(archivo) ? JSON.parse(await readFile(archivo, 'utf8')) : null;
  const disco = await anuario(anio, delAnio, antes, anio !== esteAnio);
  const suyos = [disco.porMes, ...Object.values(disco.albumes), disco.enteros?.lista, disco.bucle].flat().filter(Boolean);
  await ponerPortadas(suyos, `${PORTADAS}/${anio}`, 500);
  await guardar(archivo, disco);
  console.log(`CD de ${anio}: ${disco.veces} canciones, ${disco.minutos} minutos.`);
}
