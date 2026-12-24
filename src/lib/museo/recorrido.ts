// El paseo por la sala: dónde está la cámara y cómo se mueve.
// Una sola variable, s, dice en qué parte del recorrido va el visitante:
// 0 = entrada, 1..n = frente a cada pieza, n + 1 = pared del fondo.
// Deslizar la página, los botones, el teclado y la barra mueven s; un resorte
// la suaviza, así que todo se siente igual venga de donde venga.
import type { Camara, Medidas } from './paredes';

const RAD = Math.PI / 180;
const mezclar = (a: number, b: number, k: number) => a + (b - a) * k;
const limitar = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (x: number) => { const t = limitar(x); return t * t * t * (t * (6 * t - 15) + 10); };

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

export function crearRecorrido(calma: () => boolean) {
  let plano: Plano, puntos: Camara[] = [];
  let s = 0, v = 0, meta = 0, ritmo = 0; // ritmo: velocidad de la meta, en piezas por segundo
  let viaje: { de: number; a: number; t: number; dur: number; impulso: number } | null = null;
  let frente = 1;              // 1 = voltea a ver las piezas; 0 = va rápido y mira al frente
  let mira = { x: 0, y: 0 }, miraMeta = { x: 0, y: 0 };
  let cerca = 0, cercaMeta = 0; // acercarse al marco antes de abrir el video

  const ultima = () => puntos.length - 1;

  const camara = (): Camara => {
    const i = Math.min(ultima() - 1, Math.floor(limitar(s, 0, ultima())));
    const a = puntos[i], b = puntos[i + 1], f = s - i;
    // cerca de cada pieza hay un tramo quieto, para poder leerla
    const k = suave((f - 0.08) / 0.84);
    const c: Camara = {
      x: mezclar(a.x, b.x, k) * frente,
      y: 0,
      d: mezclar(mezclar(a.d, b.d, f), mezclar(a.d, b.d, k), frente),
      yaw: mezclar(a.yaw, b.yaw, k) * frente,
    };
    if (cerca > 0.0005) {
      const n = Math.round(s) - 1;
      if (n >= 0 && n < plano.piezas) {
        const lado = n % 2 === 0 ? 1 : -1, q = suave(cerca), dist = plano.distancia * 0.62;
        c.x = mezclar(c.x, lado * (plano.mitad - dist), q);
        c.y = mezclar(c.y, plano.marco.y, q);
        c.d = mezclar(c.d, plano.primera + n * plano.paso + lado * plano.marco.dx, q);
        c.yaw = mezclar(c.yaw, lado * 90 * RAD, q);
      }
    }
    const libre = 1 - cerca;
    c.yaw += mira.x * 2.4 * RAD * libre;
    c.x += mira.x * 16 * libre;
    c.y += mira.y * 12 * libre;
    return c;
  };

  return {
    usar(p: Plano) { plano = p; puntos = paradas(p); },
    camara,
    get s() { return s; },
    get ultima() { return ultima(); },
    /** Parada a la que va (o en la que está). */
    get destino() { return viaje ? viaje.a : Math.round(limitar(meta, 0, ultima())); },
    get viajando() { return !!viaje; },
    get cerca() { return cerca; },
    /** Sigue a la mano: la posición viene de deslizar la página. */
    seguir(x: number) { viaje = null; ritmo = 0; meta = limitar(x, 0, ultima()); },
    /** Camina hasta una parada. */
    ir(a: number) {
      const de = meta, tramo = Math.abs(a - s);
      const dur = tramo < 0.6 ? 0.55 : Math.min(2.6, 0.74 + 0.26 * tramo), falta = a - de;
      // si ya venía caminando hacia allá conserva el paso: varios toques seguidos no lo frenan
      const impulso = falta ? limitar((ritmo * dur) / falta, 0, 2.6) * falta : 0;
      viaje = { de, a, t: 0, dur, impulso };
    },
    saltar(x: number) { s = meta = limitar(x, 0, ultima()); v = ritmo = 0; viaje = null; frente = 1; },
    mirar(x: number, y: number) { miraMeta = { x, y }; },
    acercar(si: boolean) { cercaMeta = si ? 1 : 0; if (calma()) cerca = cercaMeta; },

    /** Avanza el tiempo (en segundos). Devuelve true mientras algo se mueva. */
    avanzar(dt: number) {
      if (calma()) {
        if (viaje) { meta = viaje.a; viaje = null; }
        s = meta; v = ritmo = 0; frente = 1; cerca = cercaMeta; mira = { x: 0, y: 0 };
        return false;
      }
      if (viaje) {
        viaje.t += dt;
        const k = limitar(viaje.t / viaje.dur);
        meta = mezclar(viaje.de, viaje.a, k * k * (3 - 2 * k)) + viaje.impulso * k * (1 - k) * (1 - k);
        ritmo = (6 * k * (1 - k) * (viaje.a - viaje.de) + viaje.impulso * (1 - k) * (1 - 3 * k)) / viaje.dur;
        if (k >= 1) { viaje = null; ritmo = 0; }
      }
      // resorte sin rebote, con velocidad máxima (piezas por segundo)
      const w = 11, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
      const tope = (7 * 2) / w, falta = limitar(s - meta, -tope, tope), blanco = s - falta;
      const tmp = (v + w * falta) * dt;
      v = (v - w * tmp) * e;
      s = blanco + (falta + tmp) * e;

      const seguir = (a: number, b: number, r: number) => a + (b - a) * (1 - Math.exp(-r * dt));
      const rapidez = limitar((Math.abs(v) - 2.4) / 2.2);
      frente = seguir(frente, 1 - rapidez, rapidez > 0 ? 9 : 5);
      mira = { x: seguir(mira.x, miraMeta.x, 5), y: seguir(mira.y, miraMeta.y, 5) };
      cerca = Math.abs(cercaMeta - cerca) < 0.002 ? cercaMeta : seguir(cerca, cercaMeta, 7);

      const quieto = !viaje && Math.abs(s - meta) < 0.0004 && Math.abs(v) < 0.002 && frente > 0.999
        && Math.abs(mira.x - miraMeta.x) + Math.abs(mira.y - miraMeta.y) < 0.002 && cerca === cercaMeta;
      if (quieto) { s = meta; v = 0; frente = 1; }
      return !quieto;
    },
  };
}
