// La música del Museo suena desde un solo punto: la entrada. Al alejarte se
// apaga, pierde brillo y se queda rebotando en el pasillo.
//
//   canción ─┬─ directo: distancia + paredes que se comen los agudos + de qué lado queda
//            ├─ eco: repeticiones que se van apagando
//            └─ sala: reverberación larga, con los graves retumbando
//
// El reproductor (src/lib/player.js) pone la canción; aquí solo se le da el espacio.

const mezclar = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * Cómo suena a cierta distancia (en piezas desde la entrada). Se estira con el largo del
 * pasillo: a la mitad la canción todavía se reconoce y al fondo queda su eco, nunca silencio.
 */
export function distancia(lejos: number, largo: number) {
  const q = Math.max(0, lejos), c = Math.max(2, largo / 5);
  const u = Math.min(1, Math.log1p(q / c) / Math.log1p(largo / c)); // 0 en la entrada, 1 al fondo
  const pasillo = (1 - Math.exp(-q / 2.5)) / Math.pow(1 + q / (2 * c), 1.1); // aparece al entrar y luego también se aleja
  return {
    directo: Math.pow(1 + q / c, -1.4),
    agudos: 18000 * Math.pow(0.05, u), // de 18 kHz a unos 900 Hz
    sala: 0.42 * pasillo,
    eco: 0.36 * pasillo,
    repite: mezclar(0.2, 0.58, u),     // cuántas veces rebota
  };
}

/** Respuesta de un pasillo largo: primeros rebotes sueltos y una cola que se va haciendo grave. */
export function pasillo(ctx: BaseAudioContext, segundos = 3.8) {
  const n = Math.floor(ctx.sampleRate * segundos), ir = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let canal = 0; canal < 2; canal++) {
    const x = ir.getChannelData(canal);
    let suave = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n, brillo = 0.5 * Math.exp(-5 * t) + 0.035;
      suave += brillo * (Math.random() * 2 - 1 - suave);
      x[i] = (suave / Math.sqrt(brillo)) * Math.exp(-6.2 * t) * Math.min(1, i / (ctx.sampleRate * 0.02));
    }
    [0.031, 0.057, 0.083, 0.127].forEach((s, j) => { x[Math.floor((s + canal * 0.006) * ctx.sampleRate)] += 0.5 / (j + 1); });
  }
  return ir;
}

/** Arma la sala de sonido entre una fuente y la salida. */
export function crearEco(ctx: BaseAudioContext, fuente: AudioNode, salida: AudioNode) {
  const nodo = {
    directo: ctx.createGain(), agudos: ctx.createBiquadFilter(), lado: ctx.createStereoPanner(),
    aEco: ctx.createGain(), demora: ctx.createDelay(1), repite: ctx.createGain(), opaco: ctx.createBiquadFilter(),
    aSala: ctx.createGain(), sala: ctx.createConvolver(), graves: ctx.createBiquadFilter(),
    tope: ctx.createDynamicsCompressor(),
  };
  nodo.agudos.type = nodo.opaco.type = 'lowpass';
  nodo.opaco.frequency.value = 1900;
  nodo.demora.delayTime.value = 0.38;
  nodo.graves.type = 'lowshelf'; nodo.graves.frequency.value = 160; nodo.graves.gain.value = 6; // el retumbe
  nodo.sala.buffer = pasillo(ctx);
  nodo.tope.threshold.value = -2; nodo.tope.knee.value = 2; nodo.tope.ratio.value = 20; nodo.tope.attack.value = 0.002; // que nunca sature

  fuente.connect(nodo.agudos).connect(nodo.directo).connect(nodo.lado).connect(nodo.tope);
  fuente.connect(nodo.aEco).connect(nodo.demora).connect(nodo.opaco);
  nodo.opaco.connect(nodo.repite).connect(nodo.demora);
  nodo.opaco.connect(nodo.tope);
  nodo.opaco.connect(nodo.sala); // las repeticiones también retumban
  fuente.connect(nodo.aSala).connect(nodo.sala).connect(nodo.graves).connect(nodo.tope);
  nodo.tope.connect(salida);

  /** mirada: -1 a 1. Con la entrada a la espalda, voltear a la derecha la deja del lado derecho. */
  const mover = (lejos: number, mirada: number, largo: number, suavidad = 0.12) => {
    const v = distancia(lejos, largo), t = ctx.currentTime;
    const a = (p: AudioParam, x: number) => (suavidad ? p.setTargetAtTime(x, t, suavidad) : p.setValueAtTime(x, t));
    a(nodo.directo.gain, v.directo);
    a(nodo.agudos.frequency, v.agudos);
    a(nodo.aSala.gain, v.sala);
    a(nodo.aEco.gain, v.eco);
    a(nodo.repite.gain, v.repite);
    a(nodo.lado.pan, mirada * 0.6 * Math.min(1, lejos));
  };
  mover(0, 0, 1, 0);
  return { mover };
}
