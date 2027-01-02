// Las cuentas del diario: reproducciones, días y minutos.
import { EDICION, SIN_NOMBRE, limpio, masUsado, sumar } from './limpiar.mjs';

export const MEDIDAS = ['veces', 'dias', 'minutos'];
export const claveDisco = (e) => e.album && `${limpio(e.album.replace(EDICION, ''))}|${limpio(e.artista)}`;
// La misma canción llega escrita de varias formas: "Empire Ants (feat. Little Dragon)", "YUZU (Prod. Zavalah)"
const INVITADOS = /\s*[([](?:prod|feat|ft|featuring)\b[^)\]]*[)\]]|\s+(?:feat|ft|featuring)\b\.?\s.*$|\s*[([][^)\]]*\bremaster(?:ed)?\b[^)\]]*[)\]]|\s+-\s+[^-]*\bremaster(?:ed)?\b.*$/gi;
const sinInvitados = (s) => s.replace(INVITADOS, '').trim() || s;
/** El título en limpio, o null si no tiene nombre */
export const tituloDe = (e) => (SIN_NOMBRE.test(e.cancion) ? null : limpio(sinInvitados(e.cancion)).replace(/[^\p{L}\p{N}]/gu, '') || limpio(e.cancion));
const gente = (e) => new Set([e.artista, ...e.creditos].map(limpio));
/** Dos escuchas son la misma canción si coinciden el título y al menos un artista */
export const mismaCancion = (a, b) => Boolean(tituloDe(a)) && tituloDe(a) === tituloDe(b) && !gente(a).isDisjointFrom(gente(b));
/** Una colaboración cuenta para cada quien */
export const porArtista = (escuchas) => escuchas.flatMap((e) =>
  [...new Set(e.creditos)].map((artista) => ({ ...e, artista, mbid: e.mbids[e.creditos.indexOf(artista)] ?? null })));

/**
 * Le pone a cada escucha sus segundos: lo que dura la grabación, o el tiempo hasta la siguiente
 * si la cortó antes. Sin ficha, ese mismo tiempo, y si tampoco sirve, una canción promedio.
 * `escuchas` va de la más nueva a la más vieja.
 */
export function medir(escuchas, fichas) {
  return escuchas.map((e, i) => {
    const hueco = i ? escuchas[i - 1].ts - e.ts : Infinity;
    const largo = fichas.get(e.grabacion)?.segundos || (hueco >= 45 && hueco <= 720 ? hueco : 210);
    return { ...e, segundos: Math.min(largo, hueco), salio: fichas.get(e.grabacion)?.anio ?? null };
  });
}
export const minutos = (escuchas) => Math.round(escuchas.reduce((a, e) => a + e.segundos, 0) / 60);

export function agrupar(escuchas, clave, nombre) {
  const grupos = new Map();
  for (const e of escuchas) {
    const k = clave(e);
    if (!k) continue;
    const g = grupos.get(k) ?? grupos.set(k, { lista: [], nombres: new Map(), artistas: new Map(), portadas: new Map() }).get(k);
    g.lista.push(e);
    sumar(g.nombres, nombre(e));
    sumar(g.artistas, e.firma);
    for (const p of e.portadas) sumar(g.portadas, p);
  }
  return [...grupos].map(([k, g]) => ({
    k,
    nombre: masUsado(g.nombres),
    artista: masUsado(g.artistas),
    veces: g.lista.length,
    dias: new Set(g.lista.map((e) => e.dia)).size,
    minutos: minutos(g.lista),
    portadas: g.portadas,
    lista: g.lista,
  }));
}
export const discosDe = (escuchas) => agrupar(escuchas, claveDisco, (e) => e.album);
export const artistasDe = (escuchas) => agrupar(porArtista(escuchas), (e) => limpio(e.artista), (e) => e.artista);
export function cancionesDe(escuchas) {
  const suya = new Map(); // escucha → su canción
  for (const [titulo, lista] of Map.groupBy(escuchas, tituloDe)) {
    if (!titulo) continue;
    let grupos = [];
    for (const e of lista) {
      const g = { gente: gente(e), lista: [e] };
      // si comparte artista con varios grupos, todos eran la misma canción
      grupos = [...grupos.filter((o) => {
        if (o.gente.isDisjointFrom(g.gente)) return true;
        g.gente = g.gente.union(o.gente);
        g.lista = o.lista.concat(g.lista);
        return false;
      }), g];
    }
    grupos.forEach((g, i) => g.lista.forEach((e) => suya.set(e, `${titulo}|${i}`)));
  }
  return agrupar(escuchas, (e) => suya.get(e), (e) => sinInvitados(e.cancion));
}

/** Los primeros `n` según cada medida: { veces: [...], dias: [...], minutos: [...] } */
export function primeros(grupos, n, fila) {
  return Object.fromEntries(MEDIDAS.map((m) => [m, [...grupos]
    .sort((a, b) => b[m] - a[m] || b.dias - a.dias || b.veces - a.veces || a.nombre.localeCompare(b.nombre))
    .slice(0, n).map(fila)]));
}
/** Lo que hace falta para encontrar su portada */
const buscaPortada = (g) => ({
  k: g.k, nombre: g.nombre,
  artistas: [...new Set([g.lista[0].artista, g.artista])],
  portadas: [...g.portadas].sort((a, b) => b[1] - a[1]).map(([id]) => id),
});
const cuentas = ({ veces, dias, minutos }) => ({ veces, dias, minutos });
export const filaDisco = (g) => ({ nombre: g.nombre, artista: g.artista, ...cuentas(g), busca: buscaPortada(g) });
export const filaArtista = (g) => ({ nombre: g.nombre, ...cuentas(g) });
export const filaCancion = (g) => ({ nombre: g.nombre, artista: g.artista, ...cuentas(g) });

/** `ritmo`: por día o por mes, del más viejo al más nuevo: [columna, reproducciones, días, minutos] */
export function resumir(escuchas, columnas, columnaDe) {
  const discos = discosDe(escuchas), artistas = artistasDe(escuchas);
  const porColumna = Map.groupBy(escuchas, (e) => columnaDe(e.dia));
  return {
    veces: escuchas.length,
    dias: new Set(escuchas.map((e) => e.dia)).size,
    minutos: minutos(escuchas),
    totalArtistas: artistas.length,
    totalAlbumes: discos.length,
    ritmo: columnas.map((c) => {
      const suyas = porColumna.get(c) ?? [];
      return [c, suyas.length, new Set(suyas.map((e) => e.dia)).size, minutos(suyas)];
    }),
    albumes: primeros(discos, 6, filaDisco),
    artistas: primeros(artistas, 5, filaArtista),
    canciones: primeros(cancionesDe(escuchas), 5, filaCancion),
  };
}

/** 'AAAA-MM-DD' más n días */
export const mover = (dia, n) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** Los 30 días y los 12 meses que terminan en `hoy` */
export function periodos(hoy) {
  const dias = Array.from({ length: 30 }, (_, i) => mover(hoy, i - 29));
  const [a, m] = hoy.split('-').map(Number);
  const meses = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(a, m - 12 + i, 1)).toISOString().slice(0, 7));
  return { dias, meses };
}
