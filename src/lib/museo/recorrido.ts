// El paseo por la sala: dónde está la cámara y cómo se mueve.
// Una sola variable, s, dice en qué parte del recorrido va el visitante:
// 0 = entrada, 1..n = frente a cada pieza, n + 1 = pared del fondo.
// Deslizar la página, los botones y el teclado mueven s; un resorte
// la suaviza, así que todo se siente igual venga de donde venga.
// En laptop, las flechas dejan el recorrido: se camina a pie, sin paradas, y se
// mira hacia donde uno quiera.
import { ADELANTE, type Camara, type Medidas } from './paredes';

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

// A pie: el paso va en piezas por segundo y la vuelta, en radianes por segundo
const PASO = 1.15, CARRERA = 2.4, VUELTA = 95 * RAD;
const CADENCIA = 1.9; // pisadas por segundo, a paso normal

export function crearRecorrido(calma: () => boolean) {
  // cada parada: qué tan adentro del pasillo está y hacia qué pared mira (1 derecha, -1 izquierda, 0 al frente)
  let paradas: { d: number; lado: number }[] = [], alLado = 0, giro = 0, plano: Plano;
  let s = 0, v = 0, meta = 0, ritmo = 0; // ritmo: velocidad de la meta, en piezas por segundo
  let viaje: { de: number; a: number; t: number; dur: number; impulso: number } | null = null;
  let frente = 1, vFrente = 0; // 1 = voltea a ver las piezas; 0 = pasa de largo mirando al frente

  // A pie: con las flechas se camina sin paradas y se mira a voluntad
  let aPie = false, libre = 0, vLibre = 0;     // libre: cuánto manda la vista propia sobre la del recorrido
  let direccion = 0, corre = false;            // 1 adelante, -1 atrás, 0 quieto
  let vuelta = 0, angulo = 0, vAngulo = 0;     // 0 mira al fondo, π/2 a la pared derecha, π a la entrada
  let sentido = 1, desfase = 0, vista = 0;     // hacia dónde es adelante; ajuste al bajarse; la pieza que tiene a la vista

  // Los pasos: la zancada avanza con la velocidad y en cada vuelta un pie toca el piso
  let zancada = 0, pisadas = 0;
  const andar = (dt: number) => {
    const antes = Math.floor(zancada + 0.75); // el pie cae a un cuarto de vuelta, en lo más bajo del vaivén
    zancada += dt * CADENCIA * Math.min(1.5, Math.abs(v) / PASO);
    if (Math.floor(zancada + 0.75) > antes) pisadas++;
  };

  const ultima = () => paradas.length - 1;
  const tramoDe = (x: number) => Math.min(ultima() - 1, Math.floor(limitar(x, 0, ultima())));

  const camara = (): Camara => {
    const i = tramoDe(s), a = paradas[i].d, b = paradas[i + 1].d, f = s - i;
    const m = mezclar(paradas[i].lado, paradas[i + 1].lado, suave(limitar(f))) * frente;
    const d = mezclar(mezclar(a, b, f), mezclar(a, b, suave(limitar(f))), frente * (1 - libre));
    const yaw = mezclar(m * giro, angulo, libre);
    return {
      // al mirar una pared se recarga en la otra, para que la pieza quepa completa
      x: mezclar(m * alLado, (alLado * Math.sin(angulo)) / Math.sin(giro) + desfase, libre),
      y: Math.sin(2 * Math.PI * zancada) * 5 * libre * Math.min(1, Math.abs(v)),
      d, yaw,
      luz: d + ADELANTE * plano.paso * limitar(Math.cos(yaw) / Math.cos(giro), -1, 1), // adelante es hacia donde mira
    };
  };

  /** Deja el recorrido y sigue a pie desde donde está la cámara, sin saltos. */
  const bajarse = () => {
    if (aPie) return;
    const { x, d, yaw } = camara();
    let i = 0;
    while (i < ultima() - 1 && paradas[i + 1].d <= d) i++;
    s = limitar(i + (d - paradas[i].d) / (paradas[i + 1].d - paradas[i].d), 0, ultima());
    angulo = yaw; vAngulo = 0; vuelta = 0; sentido = 1;
    desfase = x - (alLado * Math.sin(yaw)) / Math.sin(giro);
    aPie = true; libre = 1; vLibre = 0; viaje = null; ritmo = 0; frente = 1; vFrente = 0;
    vista = buscarVista();
  };
  const subirse = () => {
    if (!aPie) return;
    aPie = false; direccion = vuelta = 0; meta = s;
    angulo -= 2 * Math.PI * Math.round(angulo / (2 * Math.PI)); // regresa por el lado corto
  };
  /** La pieza que mejor se ve desde aquí: la más cercana y centrada. Frente a un tramo de pared vacía, la más próxima de ese lado. 0 si todas quedaron atrás. */
  const buscarVista = () => {
    const c = camara(), co = Math.cos(c.yaw), se = Math.sin(c.yaw), aqui = Math.round(s);
    let mejor = 0, nota = 0, proxima = 0, tramo = Infinity;
    for (let i = Math.max(1, aqui - 5); i <= Math.min(ultima() - 1, aqui + 5); i++) {
      const x = paradas[i].lado * plano.mitad - c.x, d = plano.primera + (i - 1) * plano.paso - c.d;
      const z = x * se + d * co, h = Math.abs(x * co - d * se);
      if (z <= 0) continue;
      const lejos = Math.hypot(x, d);
      if (lejos < tramo) { tramo = lejos; proxima = i; }
      if (h > z) continue;
      const n = ((1 - 0.6 * (h / z)) / lejos) * (i === vista ? 1.15 : 1); // no cambia por un pelo
      if (n > nota) { nota = n; mejor = i; }
    }
    return mejor || proxima;
  };

  return {
    /** Paradas del recorrido para un plano de sala. */
    usar(p: Plano) {
      plano = p;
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
    /** Si va caminando o volteando: lo último del frenado ya no cuenta. */
    get andando() { return !!(direccion || vuelta) || Math.abs(v) > 0.3; },
    /** Cuántas veces ha tocado el piso un pie. */
    get pisadas() { return pisadas; },
    /** Qué tan fuerte pisa, de 0 a 1: corriendo pisa más fuerte. */
    get fuerza() { return Math.min(1, Math.abs(v) / CARRERA); },
    /** Parada a la que va, en la que está o, si anda a pie, la pieza que tiene a la vista. */
    get destino() {
      if (viaje) return viaje.a;
      if (!aPie) return Math.round(limitar(meta, 0, ultima()));
      const alFondo = Math.cos(angulo) > 0.7;
      if (alFondo && s < 0.15) return 0;
      if (alFondo && s > ultima() - 0.85) return ultima();
      return vista || (Math.cos(angulo) < 0 ? 0 : ultima());
    },
    /** La parada que sigue (1) o la anterior (-1). */
    vecina(dir: number) {
      if (aPie && Math.cos(angulo) > 0.85) return dir > 0 ? Math.floor(s + 0.02) + 1 : Math.ceil(s - 0.02) - 1;
      return this.destino + dir;
    },
    get viajando() { return !!viaje; },
    /** Sigue a la mano: la posición viene de deslizar la página. */
    seguir(x: number) { subirse(); viaje = null; ritmo = 0; meta = limitar(x, 0, ultima()); },
    /** Camina hasta una parada. */
    ir(a: number) {
      subirse();
      const de = meta, tramo = Math.abs(a - s), falta = a - de;
      const dur = Math.min(1.7, 0.6 + 0.28 * tramo);
      // si ya venía caminando hacia allá conserva el paso: varios toques seguidos no lo frenan
      const impulso = falta ? limitar((ritmo * dur) / falta - (1 - CURVA), 0, 2) * falta : 0;
      viaje = { de, a, t: 0, dur, impulso };
    },
    saltar(x: number) {
      s = meta = limitar(x, 0, ultima());
      v = ritmo = vFrente = libre = vLibre = direccion = vuelta = 0;
      viaje = null; frente = 1; aPie = false;
    },

    /** A pie: 1 adelante, -1 atrás, 0 se detiene. Adelante es hacia el lado del pasillo que está mirando. */
    caminar(dir: number, corriendo: boolean) {
      if (dir) bajarse();
      direccion = aPie ? dir : 0;
      corre = corriendo;
    },
    /** A pie: gira la vista a la derecha (1) o a la izquierda (-1) mientras no se le diga 0. Se queda donde la dejes. */
    voltear(lado: number) {
      if (lado) bajarse();
      vuelta = aPie ? lado : 0;
    },

    /** Avanza el tiempo (en segundos). Devuelve true mientras algo se mueva. */
    avanzar(dt: number) {
      if (calma()) {
        if (viaje) { meta = viaje.a; viaje = null; }
        s = meta; v = ritmo = vFrente = libre = 0; frente = 1; aPie = false;
        return false;
      }
      if (aPie) {
        vAngulo += (vuelta * VUELTA - vAngulo) * (1 - Math.exp(-(vuelta ? 9 : 11) * dt));
        angulo += vAngulo * dt;
        const hacia = Math.cos(angulo);
        if (Math.abs(hacia) > 0.35) sentido = Math.sign(hacia); // de cara a la pared conserva el que traía
        v += (direccion * sentido * (corre ? CARRERA : PASO) - v) * (1 - Math.exp(-(direccion ? 5 : 8) * dt));
        s += v * dt;
        if (s < 0 || s > ultima()) { s = limitar(s, 0, ultima()); v = 0; }
        meta = s;
        desfase *= Math.exp(-6 * dt);
        andar(dt);
        vista = buscarVista();
        if (direccion || vuelta || Math.abs(v) > 0.003 || Math.abs(vAngulo) > 0.003 || Math.abs(desfase) > 0.1) return true;
        v = vAngulo = zancada = desfase = 0;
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
      andar(dt);
      // si va a pasar de largo por otras piezas no voltea a verlas: camina derecho y gira al llegar
      const lejos = viaje ? limitar(Math.abs(viaje.a - s) - 1) : 0;
      const recto = Math.max(lejos, limitar((Math.abs(v) - 2.4) / 2.2));
      [frente, vFrente] = resorte(frente, vFrente, 1 - recto, 6, dt, 9);
      if (libre) { [libre, vLibre] = resorte(libre, vLibre, 0, 7, dt, 9); if (libre < 0.0005) libre = 0; }

      const quieto = !viaje && !libre && Math.abs(s - meta) < 0.0004 && Math.abs(v) < 0.002 && frente > 0.999;
      if (quieto) { s = meta; v = vFrente = zancada = 0; frente = 1; }
      return !quieto;
    },
  };
}
