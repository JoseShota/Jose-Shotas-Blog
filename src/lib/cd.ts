// El CD del año: cada vuelta es una semana y cada brillo, una hora con música.
// Como en un CD de verdad, se lee de adentro (enero) hacia afuera (diciembre), y visto por
// el lado que lee el láser la pista corre como las manecillas y el disco gira al revés.
import sharp from 'sharp';
import type { Anuario } from './escucha';

// Radios, si el disco mide 1. Son las medidas reales: 120 mm, con un hoyo de 15.
export const HOYO = 0.125, CENTRO = 0.385, DATOS = 0.42, ORILLA = 0.965;
export const VUELTAS = 53, SEMANA = 7 * 24;
const NIVELES: [desde: number, color: string][] = [[1, '#17515a'], [5, '#1d7682'], [10, '#2aa3b2'], [15, '#6fcfda'], [20, '#d3f6fa']];

/** Horas entre el lunes de la primera semana y el 1 de enero */
export const salida = (anio: number) => ((new Date(Date.UTC(anio, 0, 1)).getUTCDay() + 6) % 7) * 24;
/** Qué tan afuera va el láser (0-1 del radio) a tantas horas del primer lunes */
export const radio = (h: number) => DATOS + (ORILLA - DATOS) * (h / (VUELTAS * SEMANA));
/** Hasta dónde va grabado */
export const grabado = ({ anio, hasta }: Pick<Anuario, 'anio' | 'hasta'>) => ((Date.parse(hasta) - Date.UTC(anio, 0, 1)) / 864e5 + 1) * 24;

/** Lo grabado, sin el disco: va sobre la plata y debajo de la luz */
export function pistaSvg(d: Pick<Anuario, 'anio' | 'porHora' | 'hasta'>, lado: number) {
  const R = lado / 2, inicio = salida(d.anio), fin = grabado(d);
  const punto = (h: number) => {
    const a = (2 * Math.PI * h) / SEMANA - Math.PI / 2, r = radio(h) * R;
    return `${(R + r * Math.cos(a)).toFixed(1)} ${(R + r * Math.sin(a)).toFixed(1)}`;
  };
  const nivel = (i: number) => NIVELES.findLastIndex(([desde]) => parseInt(d.porHora[i], 36) >= desde);
  const trazos = ['', ...NIVELES.map(() => '')]; // [0] es la pista en silencio
  for (let i = 0; i < fin;) {
    const n = nivel(i);
    let linea = `M${punto(inicio + i)}`;
    do { i++; linea += `L${punto(inicio + i)}`; } while (i < fin && nivel(i) === n);
    trazos[n + 1] += linea;
  }
  const paso = ((ORILLA - DATOS) / VUELTAS) * R;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 ${lado} ${lado}" fill="none" stroke-linejoin="round">
<path d="${trazos[0]}" stroke="#000" stroke-opacity="0.35" stroke-width="${(paso * 0.45).toFixed(2)}"/>
${NIVELES.map(([, color], i) => `<path d="${trazos[i + 1]}" stroke="${color}" stroke-width="${(paso * 0.74).toFixed(2)}"/>`).join('\n')}
</svg>`;
}

// ---------- La plata y la luz ----------
type Parada = [grado: number, r: number, g: number, b: number, a: number];
const abanico = (centro: number, fuerza: number): Parada[] => ([
  [-34, 140, 90, 255, 0], [-22, 130, 95, 255, 0.55], [-12, 60, 140, 255, 0.85], [-3, 60, 225, 215, 1],
  [6, 120, 240, 110, 0.95], [14, 250, 225, 90, 0.85], [22, 255, 140, 80, 0.6], [34, 255, 90, 130, 0],
] as Parada[]).map(([g, r, v, b, a]) => [centro + g, r, v, b, a * fuerza]);
/** El reflejo del aluminio */
export const PLATA: Parada[] = [[0, 44, 47, 49, 1], [50, 128, 134, 138, 1], [95, 36, 38, 40, 1], [140, 78, 83, 86, 1], [185, 38, 40, 42, 1], [230, 128, 134, 138, 1], [280, 34, 36, 38, 1], [322, 86, 91, 94, 1], [360, 44, 47, 49, 1]];
/** El arcoíris: se queda quieto mientras el disco gira, porque es de la luz y no del disco */
export const LUZ: Parada[] = [...abanico(48, 0.42), [140, 255, 255, 255, 0], ...abanico(228, 0.34), [300, 255, 255, 255, 0], [320, 255, 255, 255, 0.07], [340, 255, 255, 255, 0]];

export const conico = (paradas: Parada[]) => `conic-gradient(${paradas.map(([g, r, v, b, a]) => `rgb(${r} ${v} ${b} / ${a.toFixed(3)}) ${g}deg`).join(', ')})`;

/** El mismo degradado, en una imagen: para las historias */
function capa(paradas: Parada[], lado: number) {
  const px = Buffer.alloc(lado * lado * 4), R = lado / 2;
  const tabla = Array.from({ length: 721 }, (_, i) => {
    const g = i / 2, j = paradas.findIndex((p) => p[0] >= g);
    if (j <= 0) return (paradas[j] ?? paradas.at(-1)!).slice(1);
    const [a, b] = [paradas[j - 1], paradas[j]], t = (g - a[0]) / (b[0] - a[0]), alfa = a[4] + (b[4] - a[4]) * t;
    const mezcla = (k: number) => alfa ? (a[k] * a[4] * (1 - t) + b[k] * b[4] * t) / alfa : 0;
    return [mezcla(1), mezcla(2), mezcla(3), alfa];
  });
  for (let y = 0; y < lado; y++) for (let x = 0; x < lado; x++) {
    const dx = x + 0.5 - R, dy = y + 0.5 - R, r = Math.hypot(dx, dy);
    const dentro = Math.min(1, Math.max(0, R - r)) * Math.min(1, Math.max(0, r - CENTRO * R));
    if (!dentro) continue;
    const [rojo, verde, azul, alfa] = tabla[Math.round((((Math.atan2(dy, dx) * 180) / Math.PI + 450) % 360) * 2)];
    px.set([rojo, verde, azul, alfa * 255 * dentro], (y * lado + x) * 4);
  }
  return sharp(px, { raw: { width: lado, height: lado, channels: 4 } }).png().toBuffer();
}

/** El centro transparente, con su aro */
export const CENTRO_SVG = `<circle r="${(HOYO + CENTRO) / 2}" stroke="#fff" stroke-opacity="0.07" stroke-width="${CENTRO - HOYO}"/><circle r="${CENTRO}" stroke="#fff" stroke-opacity="0.3" stroke-width="0.006"/><circle r="0.285" stroke="#fff" stroke-opacity="0.18" stroke-width="0.012"/><circle r="${HOYO}" stroke="#fff" stroke-opacity="0.35" stroke-width="0.008"/>`;

/** El CD completo en una sola imagen, con el hoyo transparente */
export async function cdPng(d: Anuario, lado: number) {
  const centro = `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="-1 -1 2 2" fill="none">${CENTRO_SVG}</svg>`;
  const [plata, luz, pista] = await Promise.all([capa(PLATA, lado), capa(LUZ, lado), sharp(Buffer.from(pistaSvg(d, lado * 1.5))).resize(lado).png().toBuffer()]);
  return sharp(plata).composite([{ input: pista }, { input: luz }, { input: Buffer.from(centro) }]).png().toBuffer();
}
