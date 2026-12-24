// El paseo por la sala: dónde está la cámara y cómo se mueve.
// Una sola variable, s, dice en qué parte del recorrido va el visitante:
// 0 = entrada, 1..n = frente a cada pieza, n + 1 = pared del fondo.
// Deslizar la página, los botones, el teclado y la barra mueven s; un resorte
// la suaviza, así que todo se siente igual venga de donde venga.
import type { Camara, Medidas } from './paredes';

const RAD = Math.PI / 180;
const mezclar = (a: number, b: number, k: number) => a + (b - a) * k;
const limitar = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (x: number) => x * x * (3 - 2 * x);

/** Resorte sin rebote, con velocidad máxima. Devuelve [posición, velocidad]. */
const resorte = (x: number, v: number, meta: number, w: number, dt: number, max: number): [number, number] => {
  const q = w * dt, e = 1 / (1 + q + 0.48 * q * q + 0.235 * q * q * q);
  const falta = limitar(x - meta, (-2 * max) / w, (2 * max) / w), tmp = (v + w * falta) * dt;
  return [x - falta + (falta + tmp) * e, (v - w * tmp) * e];
};

export type Plano = Medidas & { distancia: number; giro: number };

/** Paradas del recorrido para un plano de sala. */
export function paradas(p: Plano): Camara[] {
  const out: Camara[] = [{ x: 0, y: 0, d: 0, yaw: 0 }];
  for (let i = 0; i < p.piezas; i++) {
    const lado = i % 2 === 0 ? 1 : -1;
    const d = p.primera + i * p.paso;
    out.push({
      x: lado * (p.mitad - p.distancia * Math.sin(p.giro * RAD)),
      y: 0,
      d: d - 40 - p.distancia * Math.cos(p.giro * RAD),
      yaw: lado * p.giro * RAD,
    });
  }
  out.push({ x: 0, y: 0, d: p.fin - p.distancia * 1.15, yaw: 0 });
  return out;
}

// Ajustadas para que el giro entre dos piezas sea parejo: sin arrancones y sin tardar más.
const RESORTE = 11; // qué tan pegada va la cámara a la meta
const CURVA = 0.3;  // 0 = paso constante, 1 = arranca y frena despacio

export function crearRecorrido(calma: () => boolean) {
  let puntos: Camara[] = [];
  let s = 0, v = 0, meta = 0, ritmo = 0; // ritmo: velocidad de la meta, en piezas por segundo
  let viaje: { de: number; a: number; t: number; dur: number; impulso: number } | null = null;
  let frente = 1, giro = 0; // 1 = voltea a ver las piezas; 0 = pasa de largo mirando al frente. giro: su velocidad

  const ultima = () => puntos.length - 1;

  const camara = (): Camara => {
    const i = Math.min(ultima() - 1, Math.floor(limitar(s, 0, ultima())));
    const a = puntos[i], b = puntos[i + 1], f = s - i, k = suave(limitar(f));
    return {
      x: mezclar(a.x, b.x, k) * frente,
      y: 0,
      d: mezclar(mezclar(a.d, b.d, f), mezclar(a.d, b.d, k), frente),
      yaw: mezclar(a.yaw, b.yaw, k) * frente,
    };
  };

  return {
    usar(p: Plano) { puntos = paradas(p); },
    camara,
    get s() { return s; },
    get ultima() { return ultima(); },
    /** Parada a la que va (o en la que está). */
    get destino() { return viaje ? viaje.a : Math.round(limitar(meta, 0, ultima())); },
    get viajando() { return !!viaje; },
    /** Sigue a la mano: la posición viene de deslizar la página. */
    seguir(x: number) { viaje = null; ritmo = 0; meta = limitar(x, 0, ultima()); },
    /** Camina hasta una parada. */
    ir(a: number) {
      const de = meta, tramo = Math.abs(a - s), falta = a - de;
      const dur = Math.min(1.7, 0.6 + 0.28 * tramo);
      // si ya venía caminando hacia allá conserva el paso: varios toques seguidos no lo frenan
      const impulso = falta ? limitar((ritmo * dur) / falta - (1 - CURVA), 0, 2) * falta : 0;
      viaje = { de, a, t: 0, dur, impulso };
    },
    saltar(x: number) { s = meta = limitar(x, 0, ultima()); v = ritmo = giro = 0; viaje = null; frente = 1; },

    /** Avanza el tiempo (en segundos). Devuelve true mientras algo se mueva. */
    avanzar(dt: number) {
      if (calma()) {
        if (viaje) { meta = viaje.a; viaje = null; }
        s = meta; v = ritmo = giro = 0; frente = 1;
        return false;
      }
      if (viaje) {
        viaje.t += dt;
        const k = limitar(viaje.t / viaje.dur);
        const falta = viaje.a - viaje.de;
        meta = viaje.de + falta * mezclar(k, suave(k), CURVA) + viaje.impulso * k * (1 - k) * (1 - k);
        ritmo = (falta * mezclar(1, 6 * k * (1 - k), CURVA) + viaje.impulso * (1 - k) * (1 - 3 * k)) / viaje.dur;
        if (k >= 1) { viaje = null; ritmo = 0; }
      }
      [s, v] = resorte(s, v, meta, RESORTE, dt, 9);
      // si va a pasar de largo por otras piezas no voltea a verlas: camina derecho y gira al llegar
      const lejos = viaje ? limitar(Math.abs(viaje.a - s) - 1) : 0;
      const recto = Math.max(lejos, limitar((Math.abs(v) - 2.4) / 2.2));
      [frente, giro] = resorte(frente, giro, 1 - recto, 6, dt, 9);

      const quieto = !viaje && Math.abs(s - meta) < 0.0004 && Math.abs(v) < 0.002 && frente > 0.999;
      if (quieto) { s = meta; v = giro = 0; frente = 1; }
      return !quieto;
    },
  };
}
