// El surco del año: un disco donde cada vuelta es una semana y cada brillo, una hora con música.
// Como en un disco de verdad, empieza en la orilla (enero) y termina junto a la etiqueta (diciembre),
// y se lee en contra de las manecillas, porque el que gira es el disco.
import type { Anuario } from './escucha';

export const ORILLA = 0.97, ETIQUETA = 0.36; // radios, si el disco mide 1
export const VUELTAS = 53, SEMANA = 7 * 24;
const NIVELES: [desde: number, color: string][] = [[1, '#17464d'], [5, '#1c6a75'], [10, '#23909e'], [15, '#58bcc8'], [20, '#a9e6ed']];

/** Horas entre el lunes de la primera semana y el 1 de enero */
export const salida = (anio: number) => ((new Date(Date.UTC(anio, 0, 1)).getUTCDay() + 6) % 7) * 24;
/** Qué tan adentro va la aguja (0-1 del radio) a tantas horas del primer lunes */
export const radio = (h: number) => ORILLA - 0.02 - (ORILLA - 0.04 - ETIQUETA) * (h / (VUELTAS * SEMANA));

export function discoSvg({ anio, surco, hasta }: Pick<Anuario, 'anio' | 'surco' | 'hasta'>, lado: number) {
  const R = lado / 2, inicio = salida(anio);
  const punto = (h: number) => {
    const a = -Math.PI / 2 - (2 * Math.PI * h) / SEMANA, r = radio(h) * R;
    return `${(R + r * Math.cos(a)).toFixed(1)} ${(R + r * Math.sin(a)).toFixed(1)}`;
  };
  const grabado = ((Date.parse(hasta) - Date.UTC(anio, 0, 1)) / 864e5 + 1) * 24;
  const nivel = (i: number) => NIVELES.findLastIndex(([desde]) => parseInt(surco[i], 36) >= desde);
  const trazos = ['', ...NIVELES.map(() => '')]; // [0] es el surco en silencio
  for (let i = 0; i < grabado;) {
    const n = nivel(i);
    let linea = `M${punto(inicio + i)}`;
    do { i++; linea += `L${punto(inicio + i)}`; } while (i < grabado && nivel(i) === n);
    trazos[n + 1] += linea;
  }
  const paso = ((ORILLA - ETIQUETA) / VUELTAS) * R;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 ${lado} ${lado}" fill="none" stroke-linecap="butt" stroke-linejoin="round">
<circle cx="${R}" cy="${R}" r="${R - 1}" fill="#080808" stroke="#2e2e2e" stroke-width="2"/>
<path d="${trazos[0]}" stroke="#1b1b1b" stroke-width="${(paso * 0.3).toFixed(2)}"/>
${NIVELES.map(([, color], i) => `<path d="${trazos[i + 1]}" stroke="${color}" stroke-width="${(paso * 0.66).toFixed(2)}"/>`).join('\n')}
</svg>`;
}
