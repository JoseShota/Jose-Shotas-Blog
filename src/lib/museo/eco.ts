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

/** Un nodo por donde entra el sonido y otro por donde sale ya con la reverberación del pasillo. */
type Sala = { entrada: AudioNode; salida: AudioNode };

/** La sala completa: cada sonido se multiplica por los 3.8 segundos de respuesta del pasillo. */
function salaCompleta(ctx: BaseAudioContext): Sala {
  const sala = ctx.createConvolver();
  sala.buffer = pasillo(ctx);
  return { entrada: sala, salida: sala };
}

// La sala ligera: lo que tarda cada pared en devolver el sonido y sus medidas para que se apague
// igual que la completa, en graves y en agudos
const REBOTES = [0.0811, 0.0983, 0.1193, 0.1409, 0.1637, 0.1871, 0.2099, 0.2371];
const CAE = 10.6, CAE_AGUDO = 20.8, DESDE = 1900; // decibeles que pierde por segundo en graves y en agudos, y desde qué tono
const INICIO = 0.17, NIVEL_INICIO = 2.65, NIVEL_COLA = 1.6;

/**
 * El mismo pasillo con mucho menos trabajo, para teléfono y tablet: solo el inicio es el de la
 * sala completa y la cola son ocho rebotes que se alimentan entre sí. La completa ocupaba tanto
 * al procesador que el sonido se trababa.
 */
function salaLigera(ctx: BaseAudioContext): Sala {
  const inicio = ctx.createConvolver(), alInicio = ctx.createGain(), aCola = ctx.createGain();
  const separa = ctx.createChannelSplitter(2), junta = ctx.createChannelMerger(2), cruce = ctx.createGain(), salida = ctx.createGain();
  const todo = pasillo(ctx), n = Math.round(INICIO * ctx.sampleRate), corto = ctx.createBuffer(2, n, ctx.sampleRate);
  for (const canal of [0, 1]) {
    const x = corto.getChannelData(canal), final = n / 3;
    x.set(todo.getChannelData(canal).subarray(0, n));
    for (let j = 0; j < final; j++) x[n - 1 - j] *= j / final; // se desvanece mientras entra la cola
  }
  inicio.buffer = corto;
  alInicio.gain.value = NIVEL_INICIO; aCola.gain.value = NIVEL_COLA;
  cruce.gain.value = -2 / REBOTES.length;
  inicio.connect(alInicio).connect(salida);
  inicio.connect(aCola).connect(separa);
  junta.connect(salida);
  REBOTES.forEach((segundos, i) => {
    const demora = ctx.createDelay(0.3);
    demora.delayTime.value = Math.round(segundos * ctx.sampleRate) / ctx.sampleRate; // entre dos muestras se comería los agudos
    // cada pared: en cada vuelta los agudos pierden más que los graves
    const grave = 10 ** ((-CAE * segundos) / 20), agudo = 10 ** ((-CAE_AGUDO * segundos) / 20), k = Math.tan((Math.PI * DESDE) / ctx.sampleRate);
    const pared = ctx.createIIRFilter([(grave * k + agudo) / (k + 1), (grave * k - agudo) / (k + 1)], [1, (k - 1) / (k + 1)]);
    separa.connect(demora, i % 2);
    demora.connect(pared).connect(demora);
    cruce.connect(demora);
    pared.connect(cruce);
    pared.connect(junta, 0, i % 2);
  });
  return { entrada: inicio, salida };
}

/** Arma la sala de sonido entre una fuente y la salida. ligera: para teléfono y tablet. */
export function crearEco(ctx: BaseAudioContext, fuente: AudioNode, salida: AudioNode, ligera = false) {
  const sala = ligera ? salaLigera(ctx) : salaCompleta(ctx);
  const nodo = {
    directo: ctx.createGain(), agudos: ctx.createBiquadFilter(), lado: ctx.createStereoPanner(),
    aEco: ctx.createGain(), demora: ctx.createDelay(1), repite: ctx.createGain(), opaco: ctx.createBiquadFilter(),
    aSala: ctx.createGain(), graves: ctx.createBiquadFilter(),
    tope: ctx.createDynamicsCompressor(),
  };
  nodo.agudos.type = nodo.opaco.type = 'lowpass';
  nodo.opaco.frequency.value = 1900;
  nodo.agudos.frequency.automationRate = 'k-rate'; // recalcular el filtro en cada muestra no se oye y cuesta el triple
  nodo.demora.delayTime.value = 0.38;
  nodo.graves.type = 'lowshelf'; nodo.graves.frequency.value = 160; nodo.graves.gain.value = 6; // el retumbe
  nodo.tope.threshold.value = -2; nodo.tope.knee.value = 2; nodo.tope.ratio.value = 20; nodo.tope.attack.value = 0.002; // que nunca sature

  fuente.connect(nodo.agudos).connect(nodo.directo).connect(nodo.lado).connect(nodo.tope);
  fuente.connect(nodo.aEco).connect(nodo.demora).connect(nodo.opaco);
  nodo.opaco.connect(nodo.repite).connect(nodo.demora);
  nodo.opaco.connect(nodo.tope);
  nodo.opaco.connect(sala.entrada); // las repeticiones también retumban
  fuente.connect(nodo.aSala).connect(sala.entrada);
  sala.salida.connect(nodo.graves).connect(nodo.tope);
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
