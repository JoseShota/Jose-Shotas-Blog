// El paseo por la sala: dónde está la cámara y cómo se mueve.
// Una sola variable, s, dice en qué parte del recorrido va el visitante:
// 0 = entrada, 1..n = frente a cada pieza, n + 1 = pared del fondo.
// Deslizar la página, los botones, el teclado y la barra mueven s; un resorte
// la suaviza, así que todo se siente igual venga de donde venga.
// En laptop, las flechas dejan el recorrido y se camina a pie, sin paradas.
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

// Ajustadas para que el giro entre dos piezas sea parejo: sin arrancones y sin tardar más.
const RESORTE = 11; // qué tan pegada va la cámara a la meta
const CURVA = 0.3;  // 0 = paso constante, 1 = arranca y frena despacio

// Caminata libre, en piezas por segundo
const PASO = 1.15, CARRERA = 2.4;

export function crearRecorrido(calma: () => boolean) {
  // cada parada: qué tan adentro del pasillo está y hacia qué pared mira (1 derecha, -1 izquierda, 0 al frente)
  let paradas: { d: number; lado: number }[] = [], alLado = 0, giro = 0;
  let s = 0, v = 0, meta = 0, ritmo = 0; // ritmo: velocidad de la meta, en piezas por segundo
  let viaje: { de: number; a: number; t: number; dur: number; impulso: number } | null = null;
  let frente = 1, vFrente = 0; // 1 = voltea a ver las piezas; 0 = pasa de largo mirando al frente

  // A pie: con las flechas se camina sin paradas y se voltea a voluntad
  let aPie = false, libre = 0, vLibre = 0;     // libre: cuánto manda la mirada propia sobre la del recorrido
  let direccion = 0, corre = false;            // 1 adelante, -1 atrás, 0 quieto
  let mirada = 0, vMirada = 0, voltea = 0;     // -1 pared izquierda, 0 al frente, 1 pared derecha
  let iman = 0, zancada = 0;                   // la pieza frente a la que se detiene; el vaivén de los pasos

  const ultima = () => paradas.length - 1;
  const tramoDe = (x: number) => Math.min(ultima() - 1, Math.floor(limitar(x, 0, ultima())));
  const miradaActual = () => {
    const i = tramoDe(s);
    return mezclar(mezclar(paradas[i].lado, paradas[i + 1].lado, suave(limitar(s - i))) * frente, mirada, libre);
  };

  const camara = (): Camara => {
    const i = tramoDe(s), a = paradas[i].d, b = paradas[i + 1].d, f = s - i, m = miradaActual();
    return {
      x: m * alLado,
      y: Math.sin(zancada) * 5 * libre * Math.min(1, Math.abs(v)),
      d: mezclar(mezclar(a, b, f), mezclar(a, b, suave(limitar(f))), frente * (1 - libre)),
      yaw: m * giro,
    };
  };

  /** Deja el recorrido y sigue a pie desde donde está la cámara, sin saltos. */
  const bajarse = () => {
    if (aPie) return;
    const { d } = camara(), m = miradaActual();
    let i = 0;
    while (i < ultima() - 1 && paradas[i + 1].d <= d) i++;
    s = limitar(i + (d - paradas[i].d) / (paradas[i + 1].d - paradas[i].d), 0, ultima());
    mirada = m; vMirada = 0;
    voltea = Math.abs(m) > 0.5 ? Math.sign(m) : 0;
    aPie = true; libre = 1; vLibre = 0; viaje = null; ritmo = 0; frente = 1; vFrente = 0;
    apuntar();
  };
  const subirse = () => { aPie = false; direccion = 0; meta = s; };
  /** Elige la pieza más cercana de la pared que está viendo. */
  function apuntar() {
    const aqui = s + v * 0.2 + 0.1; // entre dos iguales, la de adelante
    iman = 0;
    paradas.forEach((p, i) => {
      if (voltea && p.lado === voltea && (!iman || Math.abs(i - aqui) < Math.abs(iman - aqui))) iman = i;
    });
  }

  return {
    /** Paradas del recorrido para un plano de sala. */
    usar(p: Plano) {
      giro = p.giro * RAD;
      alLado = p.mitad - p.distancia * Math.sin(giro);
      paradas = [
        { d: 0, lado: 0 },
        ...Array.from({ length: p.piezas }, (_, i) => ({ d: p.primera + i * p.paso - 40 - p.distancia * Math.cos(giro), lado: i % 2 === 0 ? 1 : -1 })),
        { d: p.fin - p.distancia * 1.15, lado: 0 },
      ];
    },
    camara,
    get s() { return s; },
    get ultima() { return ultima(); },
    get aPie() { return aPie; },
    /** Parada a la que va, en la que está o, si anda a pie, la pieza que tiene a la vista. */
    get destino() {
      if (viaje) return viaje.a;
      if (!aPie) return Math.round(limitar(meta, 0, ultima()));
      if (voltea) return iman;
      return s < 0.15 ? 0 : s > ultima() - 0.85 ? ultima() : Math.min(ultima() - 1, Math.ceil(s + 0.3));
    },
    /** La parada que sigue (1) o la anterior (-1). */
    vecina(dir: number) {
      if (aPie && !voltea) return dir > 0 ? Math.floor(s + 0.02) + 1 : Math.ceil(s - 0.02) - 1;
      return this.destino + dir;
    },
    get viajando() { return !!viaje; },
    /** Sigue a la mano: la posición viene de deslizar la página. */
    seguir(x: number) { subirse(); viaje = null; ritmo = 0; meta = limitar(x, 0, ultima()); },
    /** Camina hasta una parada. */
    ir(a: number) {
      if (aPie) subirse();
      const de = meta, tramo = Math.abs(a - s), falta = a - de;
      const dur = Math.min(1.7, 0.6 + 0.28 * tramo);
      // si ya venía caminando hacia allá conserva el paso: varios toques seguidos no lo frenan
      const impulso = falta ? limitar((ritmo * dur) / falta - (1 - CURVA), 0, 2) * falta : 0;
      viaje = { de, a, t: 0, dur, impulso };
    },
    saltar(x: number) {
      s = meta = limitar(x, 0, ultima());
      v = ritmo = vFrente = libre = vLibre = direccion = 0;
      viaje = null; frente = 1; aPie = false;
    },

    /** A pie: 1 adelante, -1 atrás, 0 se detiene. */
    caminar(dir: number, corriendo: boolean, sinVoltear: boolean) {
      if (dir) bajarse();
      if (!aPie) return;
      if (dir && !direccion && sinVoltear) voltea = 0; // al echar a andar la vista regresa al frente
      if (!dir && direccion) { direccion = 0; apuntar(); }
      direccion = dir;
      corre = corriendo;
    },
    /** A pie: mira la pared derecha (1), la izquierda (-1) o al frente (0). */
    voltear(lado: number) {
      bajarse();
      // si ya veía esa pared, sigue con la próxima pieza de ese lado
      if (lado && voltea === lado) { if (!direccion && iman + 2 < ultima()) iman += 2; return; }
      voltea = lado;
      apuntar();
    },

    /** Avanza el tiempo (en segundos). Devuelve true mientras algo se mueva. */
    avanzar(dt: number) {
      if (calma()) {
        if (viaje) { meta = viaje.a; viaje = null; }
        s = meta; v = ritmo = vFrente = libre = 0; frente = 1; aPie = false;
        return false;
      }
      if (aPie) {
        if (!direccion && voltea) [s, v] = resorte(s, v, iman, 5, dt, 3); // se acomoda frente a la pieza
        else {
          v += (direccion * (corre ? CARRERA : PASO) - v) * (1 - Math.exp(-(direccion ? 5 : 8) * dt));
          s += v * dt;
          if (s < 0 || s > ultima()) { s = limitar(s, 0, ultima()); v = 0; }
          if (voltea) apuntar();
        }
        meta = s;
        zancada += dt * 2 * Math.PI * 1.9 * Math.min(1.5, Math.abs(v) / PASO);
        [mirada, vMirada] = resorte(mirada, vMirada, voltea, 6, dt, 9);
        const quieto = !direccion && Math.abs(v) < 0.003 && Math.abs(mirada - voltea) < 0.0006 && (!voltea || Math.abs(s - iman) < 0.0004);
        if (!quieto) return true;
        v = vMirada = zancada = 0; mirada = voltea;
        // quedó de frente a una pieza: es una parada normal del recorrido
        if (voltea) { s = meta = iman; aPie = false; libre = 0; }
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
      [frente, vFrente] = resorte(frente, vFrente, 1 - recto, 6, dt, 9);
      if (libre) { [libre, vLibre] = resorte(libre, vLibre, 0, 7, dt, 9); if (libre < 0.0005) libre = 0; }

      const quieto = !viaje && !libre && Math.abs(s - meta) < 0.0004 && Math.abs(v) < 0.002 && frente > 0.999;
      if (quieto) { s = meta; v = vFrente = 0; frente = 1; }
      return !quieto;
    },
  };
}
