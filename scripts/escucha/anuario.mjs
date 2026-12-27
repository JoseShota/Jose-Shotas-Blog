// El CD del año: lo que se cuenta en /musica/<año>. Se arma durante diciembre y se cierra
// en los primeros días de enero; después ese archivo ya no cambia.
import { SIN_NOMBRE, limpio } from './limpiar.mjs';
import {
  artistasDe, cancionesDe, claveCancion, claveDisco, discosDe, filaArtista, filaCancion, filaDisco, minutos, mover, porArtista, primeros,
} from './diario.mjs';
import { oyentes, paises, pistas } from './fuentes.mjs';

const POCOS = 50; // personas en ListenBrainz: de ahí para abajo es una joya escondida
const OTRA_VERSION = /\b(remix|mix|edit|rework|bootleg)\b/i; // su ficha trae el año de la original
const mejor = (lista, medida) => lista.reduce((a, b) => (medida(b) > medida(a) ? b : a));

/** Un carácter por hora del año, con las canciones que sonaron (en base 36, máximo 35) */
function porHora(escuchas, dias) {
  const horas = new Uint16Array(dias.length * 24), lugar = new Map(dias.map((d, i) => [d, i]));
  for (const e of escuchas) horas[lugar.get(e.dia) * 24 + e.hora]++;
  return [...horas].map((n) => Math.min(n, 35).toString(36)).join('');
}

/** El disco al que más días volvió cada mes, sin repetir: si uno ganó dos meses, se queda en el mejor */
function discoPorMes(escuchas, anio) {
  const meses = Array.from({ length: 12 }, (_, i) => `${anio}-${String(i + 1).padStart(2, '0')}`);
  const parejas = meses.flatMap((mes) => discosDe(escuchas.filter((e) => e.dia.startsWith(mes))).map((d) => ({ mes, ...d })))
    .sort((a, b) => b.dias - a.dias || b.veces - a.veces);
  const elegidos = new Map(), usados = new Set();
  for (const p of parejas) {
    if (elegidos.has(p.mes) || usados.has(p.k)) continue;
    elegidos.set(p.mes, p);
    usados.add(p.k);
  }
  return meses.filter((m) => elegidos.has(m)).map((mes) => ({ mes, ...filaDisco(elegidos.get(mes)) }));
}

/** Cada vez que puso la misma canción en cuanto terminó. `escuchas` va de la más vieja a la más nueva. */
function repeticiones(escuchas) {
  const otraVez = escuchas.filter((e, i) => {
    const antes = escuchas[i - 1];
    return antes && claveCancion(e) && (e.album || e.grabacion) && claveCancion(e) === claveCancion(antes) && e.ts - antes.ts <= 1800;
  });
  if (!otraVez.length) return null;
  const { nombre, artista, veces } = mejor(cancionesDe(otraVez), (c) => c.veces);
  return { total: otraVez.length, nombre, artista, veces };
}

/** El disco que más sonó en un solo día */
function enBucle(escuchas) {
  const dias = [...Map.groupBy(escuchas, (e) => e.dia)].map(([dia, lista]) => ({ dia, disco: mejor([{ veces: 0 }, ...discosDe(lista)], (d) => d.veces) }));
  const { dia, disco } = mejor(dias, (d) => d.disco.veces);
  if (!disco.k) return null;
  return { ...filaDisco(disco), dia, vueltas: Math.round(disco.veces / new Set(disco.lista.map((e) => limpio(e.titulo))).size) };
}

/**
 * Los discos que puso de principio a fin: al menos 9 de cada 10 pistas, una tras otra. Si al
 * terminar vuelve a empezar, es otra vuelta. `escuchas` va de la más vieja a la más nueva.
 */
async function enteros(escuchas, discos) {
  const tandas = [];
  for (const e of escuchas) {
    const t = tandas.at(-1), k = claveDisco(e);
    if (k && t?.k === k && e.ts - t.lista.at(-1).ts <= 1800) t.lista.push(e);
    else tandas.push({ k, lista: [e] });
  }
  // solo se preguntan los discos que pueden estar completos
  const candidatas = tandas.filter((t) => t.k && t.lista.length >= 5);
  const suyo = new Map(candidatas.map((t) => [t.k, t.lista.find((e) => e.lanzamiento)?.lanzamiento]));
  const total = await pistas([...suyo.values()].filter(Boolean));
  const discoDe = new Map(discos.map((d) => [d.k, d]));
  // Si MusicBrainz no conoce el disco pero Jose lo puso mucho, sus pistas son las que ya sonaron
  const pistasDe = (k) => {
    const oidas = new Set(discoDe.get(k).lista.map((e) => limpio(e.titulo))).size;
    return total.get(suyo.get(k)) ?? (discoDe.get(k).veces >= 5 * oidas ? oidas : null);
  };
  const vueltas = [];
  for (const { k, lista } of candidatas) {
    const n = pistasDe(k);
    if (!(n >= 5)) continue;
    let oidas = new Set(), repetidas = 0;
    const cerrar = () => { if (oidas.size + repetidas >= 0.9 * n) vueltas.push(k); oidas = new Set(); repetidas = 0; };
    for (const e of lista) {
      const pista = limpio(e.titulo);
      if (SIN_NOMBRE.test(e.titulo)) repetidas++; // en un disco de puras "untitled" solo se pueden contar
      else if (oidas.has(pista) && oidas.size >= 0.9 * n) { cerrar(); oidas.add(pista); }
      else oidas.add(pista);
      if (repetidas >= n) cerrar();
    }
    cerrar();
  }
  if (!vueltas.length) return null;
  const cuenta = [...Map.groupBy(vueltas, (k) => k)].map(([k, v]) => ({ ...filaDisco(discoDe.get(k)), vueltas: v.length })).sort((a, b) => b.vueltas - a.vueltas || b.dias - a.dias);
  return { vueltas: vueltas.length, discos: cuenta.length, lista: cuenta.slice(0, 5) };
}

function epocas(escuchas) {
  const con = escuchas.filter((e) => e.salio && !OTRA_VERSION.test(e.titulo));
  if (!con.length) return null;
  const anios = [...Map.groupBy(con, (e) => e.salio)].sort((a, b) => a[0] - b[0]);
  const primera = mejor(cancionesDe(anios[0][1]), (c) => c.veces);
  return {
    total: con.length,
    anios: anios.map(([a, l]) => [a, l.length]),
    primera: { nombre: primera.nombre, artista: primera.artista, anio: anios[0][0] },
  };
}

const conId = (escuchas) => {
  const ids = Map.groupBy(porArtista(escuchas).filter((e) => e.mbid), (e) => e.mbid);
  return [...ids].map(([id, lista]) => ({ id, nombre: lista[0].artista, veces: lista.length, dias: new Set(lista.map((e) => e.dia)).size }));
};

async function mapa(artistas) {
  const suyos = [...artistas].sort((a, b) => b.veces - a.veces).slice(0, 1000);
  const pais = await paises(suyos.map((a) => a.id));
  const grupos = Map.groupBy(suyos.filter((a) => /^[A-Z]{2}$/.test(pais.get(a.id)) && !/^X/.test(pais.get(a.id))), (a) => pais.get(a.id));
  return [...grupos].map(([codigo, lista]) => ({
    codigo, artistas: lista.length, veces: lista.reduce((n, a) => n + a.veces, 0), artista: mejor(lista, (a) => a.dias * 1e4 + a.veces).nombre,
  })).sort((a, b) => b.veces - a.veces);
}

async function joyas(artistas) {
  const suyos = [...artistas].sort((a, b) => b.dias - a.dias || b.veces - a.veces).slice(0, 400);
  const gente = await oyentes(suyos.map((a) => a.id));
  return suyos.filter((a) => gente.get(a.id) <= POCOS).slice(0, 5).map((a) => ({ nombre: a.nombre, veces: a.veces, dias: a.dias, oyentes: gente.get(a.id) }));
}

/** `escuchas`: las del año, ya medidas, de la más nueva a la más vieja. `antes`: lo último que se guardó. */
export async function anuario(anio, escuchas, antes, cerrado) {
  const dias = [];
  for (let d = `${anio}-01-01`; d.startsWith(anio); d = mover(d, 1)) dias.push(d);
  const viejas = [...escuchas].reverse(), discos = discosDe(escuchas), artistas = artistasDe(escuchas), canciones = cancionesDe(escuchas), suyos = conId(escuchas);
  // Si un servicio no contesta, se queda lo de ayer
  const intentar = async (que, tarea) => {
    try { return await tarea(); } catch (e) { console.log(`::warning::Anuario sin actualizar ${que}. ${e.message}`); return antes?.[que] ?? null; }
  };

  const porDia = [...Map.groupBy(viejas, (e) => e.dia)].map(([dia, l]) => ({ dia, veces: l.length, minutos: minutos(l) }));
  const horas = Array.from({ length: 24 }, (_, h) => escuchas.filter((e) => e.hora === h).length);
  let racha = { dias: 0 }, seguidos = 0;
  for (const [i, { dia }] of porDia.entries()) {
    seguidos = i && mover(porDia[i - 1].dia, 1) === dia ? seguidos + 1 : 1;
    if (seguidos > racha.dias) racha = { dias: seguidos, desde: mover(dia, 1 - seguidos), hasta: dia };
  }

  return {
    anio: Number(anio),
    hasta: escuchas[0].dia, cerrado,
    veces: escuchas.length, dias: porDia.length, minutos: minutos(escuchas),
    totalArtistas: artistas.length, totalAlbumes: discos.length, totalCanciones: canciones.length,
    porHora: porHora(escuchas, dias),
    porMes: discoPorMes(escuchas, anio),
    albumes: primeros(discos, 5, filaDisco),
    artistas: primeros(artistas, 5, filaArtista),
    canciones: primeros(canciones, 5, filaCancion),
    enteros: await intentar('enteros', () => enteros(viejas, discos)),
    bucle: enBucle(escuchas),
    repeticiones: repeticiones(viejas),
    epocas: epocas(escuchas),
    paises: await intentar('paises', () => mapa(suyos)),
    joyas: await intentar('joyas', () => joyas(suyos)),
    racha, hora: horas.indexOf(Math.max(...horas)),
    mayor: mejor(porDia, (d) => d.minutos),
  };
}
