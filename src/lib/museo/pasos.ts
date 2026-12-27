// El sonido de tus pasos en el pasillo del Museo. No son grabaciones: cada pisada se
// construye aquí (talón, punta y el roce de la suela) y se le pone el eco de la sala una
// sola vez, al cargar la página. Al caminar solo se reproduce, así que no le cuesta nada
// al recorrido.
import { pasillo } from './eco';

const TASA = 44100, COLA = 2.6; // segundos que tarda en apagarse el eco de una pisada
const DURA = 1.9;               // y los que se guardan: lo demás ya no se oye y pesa al sonar encimado
const VARIAS = 3;               // pisadas distintas por pie, para que no suene a máquina
const NIVEL = 0.36;

const azar = (centro: number, cuanto: number) => centro * (1 + cuanto * (2 * Math.random() - 1));

/** Un golpe contra el piso: resonancias que se apagan rápido y un chasquido de ruido. */
function golpe(x: Float32Array, cuando: number, fuerza: number, tonos: [hz: number, nivel: number, dura: number][], chasquido: number) {
  const inicio = Math.round(cuando * TASA), n = Math.min(x.length - inicio, Math.round(0.16 * TASA));
  const voces = tonos.map(([hz, nivel, dura]) => ({ w: 2 * Math.PI * azar(hz, 0.08), a: azar(nivel, 0.2), dura: azar(dura, 0.15) }));
  let ruido = 0;
  for (let i = 0; i < n; i++) {
    const t = i / TASA;
    let y = 0;
    for (const { w, a, dura } of voces) y += a * Math.sin(w * t) * Math.exp(-t / dura);
    ruido += 0.36 * (Math.random() * 2 - 1 - ruido);
    y += chasquido * ruido * Math.exp(-t / 0.007);
    x[inicio + i] += fuerza * y * Math.min(1, t / 0.0012);
  }
}

/** Una pisada de suela sobre piso pulido, sin eco. */
function pisada(ctx: BaseAudioContext) {
  const b = ctx.createBuffer(1, Math.round(0.4 * TASA), TASA), x = b.getChannelData(0);
  const punta = azar(0.105, 0.12);
  golpe(x, 0.002, 1, [[92, 0.38, 0.024], [215, 0.45, 0.018], [470, 0.42, 0.012], [1120, 0.3, 0.007]], 1.5);
  golpe(x, punta, 0.42, [[150, 0.3, 0.016], [390, 0.42, 0.011], [880, 0.36, 0.008], [1900, 0.22, 0.005]], 1.7);
  // la suela roza el piso entre el talón y la punta
  let a = 0, c = 0;
  for (let i = 0, de = Math.round(0.03 * TASA), n = Math.round(punta * TASA); i < n; i++) {
    a += 0.42 * (Math.random() * 2 - 1 - a); c += 0.12 * (a - c);
    x[de + i] += 0.035 * (a - c) * Math.sin((Math.PI * i) / n);
  }
  return b;
}

/** Las pisadas ya con el eco del pasillo: primero las del pie izquierdo, luego las del derecho. */
async function grabar() {
  const cuantas = 2 * VARIAS, dura = Math.round(DURA * TASA);
  const ctx = new OfflineAudioContext(2, cuantas * dura, TASA);
  const sala = ctx.createConvolver(), eco = ctx.createGain(), graves = ctx.createBiquadFilter();
  sala.buffer = pasillo(ctx, COLA);
  eco.gain.value = 0.9;
  graves.type = 'highpass'; graves.frequency.value = 70;
  sala.connect(eco).connect(graves).connect(ctx.destination);
  for (let i = 0; i < cuantas; i++) {
    const s = ctx.createBufferSource(), lado = ctx.createStereoPanner();
    s.buffer = pisada(ctx);
    lado.pan.value = i < VARIAS ? -0.22 : 0.22;
    s.connect(lado).connect(ctx.destination);
    s.connect(sala);
    s.start((i * dura) / TASA);
  }
  const todo = await ctx.startRendering();
  return Array.from({ length: cuantas }, (_, i) => {
    const b = ctx.createBuffer(2, dura, TASA);
    for (const canal of [0, 1]) {
      const x = b.getChannelData(canal);
      x.set(todo.getChannelData(canal).subarray(i * dura, (i + 1) * dura));
      for (let j = 0, n = 0.3 * TASA; j < n; j++) x[dura - 1 - j] *= j / n; // el final se desvanece, sin corte
    }
    return b;
  });
}

type Audio = {
  /** El volumen del reproductor en este momento, de 0 a 1. */
  volumen(): number;
  abrir(): AudioContext | null;
  descansar(): void;
};

export function crearPasos(audio: Audio) {
  let ctx: AudioContext | null = null, pisadas: AudioBuffer[] = [], ultima = -1, dormir = 0, cerrado = false;

  // Se construyen cuando el navegador está libre; si no puede, el Museo se recorre en silencio
  const preparar = () => { if (!cerrado) grabar().then((p) => { pisadas = p; }, () => {}); };
  if ('requestIdleCallback' in window) requestIdleCallback(preparar, { timeout: 3000 }); else setTimeout(preparar, 800);

  const despertar = () => {
    clearTimeout(dormir);
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  };
  return {
    /** El navegador solo deja sonar después de un toque o una tecla: aquí se le pide permiso. */
    permitir() {
      ctx ??= audio.abrir();
      despertar();
    },
    despertar,
    pisar(pie: number, fuerza: number) {
      const nivel = audio.volumen();
      if (ctx?.state !== 'running' || !pisadas.length || !nivel) return;
      let cual = Math.floor(Math.random() * VARIAS);
      if (cual === ultima) cual = (cual + 1) % VARIAS;
      ultima = cual;
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = pisadas[pie * VARIAS + cual];
      s.playbackRate.value = azar(1, 0.05);
      g.gain.value = NIVEL * nivel * azar(0.55 + 0.45 * fuerza, 0.12);
      s.connect(g).connect(ctx.destination);
      s.start();
      // parado un rato, el audio se apaga para no gastar batería
      clearTimeout(dormir);
      dormir = window.setTimeout(() => audio.descansar(), 1000 * DURA + 1500);
    },
    cerrar() { cerrado = true; clearTimeout(dormir); ctx = null; },
  };
}
