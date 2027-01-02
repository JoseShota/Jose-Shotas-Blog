// =====================================================================
//  Motor del reproductor de la cueva
//  Un único elemento <audio> que vive en memoria mientras navegas: gracias
//  al router de Astro (ClientRouter) la música no se corta al cambiar de
//  página. Todas las vistas (mini-reproductor, Curaduría, canciones dentro
//  de un escrito) leen y controlan este mismo estado.
// =====================================================================
import vol1 from '../data/playlist.json';
import vol2 from '../data/playlist-vol2.json';
import { portada } from './portadas.js';

export const TRACKS = { vol1, vol2 };

// Cuando conectes un dominio propio a R2 (p. ej. https://media.joseshota.net),
// define PUBLIC_MEDIA_BASE en Vercel y todas las URLs cambiarán solas.
const R2_DEV = 'https://pub-aaf3924643cd497aa862a84aa6eaadb0.r2.dev';
const MEDIA_BASE = (import.meta.env.PUBLIC_MEDIA_BASE || '').replace(/\/$/, '');
// La misma canción servida desde este sitio (ver vercel.json): el navegador solo
// deja ponerle eco a un audio propio.
const ecoUrl = (url) => '/eco' + new URL(url).pathname;
export const mediaUrl = (url) => (url && MEDIA_BASE ? url.replace(R2_DEV, MEDIA_BASE) : url);

const STORAGE_KEY = 'cueva-player-v2';
const isBrowser = typeof window !== 'undefined';

const initialState = {
  collectionId: null,
  index: 0,
  isPlaying: false,
  isLoading: false,
  time: 0,
  duration: 0,
  volume: 1,
  muted: false,
  shuffle: false,
  repeat: 'off', // 'off' | 'all' | 'one'
  error: null,
};

function createPlayer() {
  let state = { ...initialState };
  let order = null; // orden aleatorio de índices cuando shuffle está activo
  const listeners = new Set();
  let audio = null;
  let lastPersist = 0;
  let pendingSeek = null;

  const emit = () => listeners.forEach((fn) => fn(state));
  const set = (patch) => {
    state = { ...state, ...patch };
    emit();
  };

  const tracks = () => (state.collectionId ? TRACKS[state.collectionId] || [] : []);
  const currentTrack = () => tracks()[state.index] || null;

  function persist(force = false) {
    const now = Date.now();
    if (!force && now - lastPersist < 2000) return;
    lastPersist = now;
    try {
      const { collectionId, index, time, volume, muted, shuffle, repeat } = state;
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ collectionId, index, time, volume, muted, shuffle, repeat }));
    } catch { /* almacenamiento no disponible: no pasa nada */ }
  }

  // Normalmente la música sale directo de un <audio>. En el Museo pasa por un
  // segundo <audio> conectado a la sala de sonido (src/lib/museo/eco.ts); fuera
  // de ahí se vuelve al directo, que es el que sigue sonando con el teléfono bloqueado.
  let directo = null;
  let sala = null; // { audio, eco } una vez creada
  let ctx = null;  // el audio del Museo: uno solo para la música y los pasos, dos a la vez se estorban en el teléfono
  let enSala = false;
  let lugar = { lejos: 0, mirada: 0, largo: 1 };

  const urlPara = (a, track) => (a === sala?.audio ? ecoUrl(track.src) : mediaUrl(track.src));
  // Si la sala de sonido no se puede usar, al menos la música se aleja
  const volumenPara = (a) => state.volume * (enSala && a === directo ? 1 / (1 + lugar.lejos / Math.max(2, lugar.largo / 6)) : 1);

  function getAudio() {
    if (!audio) audio = directo = crearAudio();
    return audio;
  }

  function crearAudio() {
    const propio = new Audio();
    propio.preload = 'metadata';
    const on = (evento, fn) => propio.addEventListener(evento, () => { if (propio === audio) fn(); });
    on('timeupdate', () => {
      set({ time: audio.currentTime || 0 });
      persist();
      updatePositionState();
    });
    on('loadedmetadata', () => {
      if (pendingSeek != null) {
        audio.currentTime = Math.min(pendingSeek, audio.duration || pendingSeek);
        pendingSeek = null;
      }
      set({ duration: audio.duration || 0, isLoading: false });
    });
    on('waiting', () => set({ isLoading: true }));
    on('playing', () => set({ isLoading: false, isPlaying: true, error: null }));
    on('play', () => set({ isPlaying: true }));
    on('pause', () => { set({ isPlaying: false }); persist(true); });
    on('ended', onEnded);
    on('error', () => {
      if (!audio.src) return;
      if (propio === sala?.audio) { salirDeSala(true); return; } // sin sala de sonido, sigue directo
      set({ error: 'load', isLoading: false, isPlaying: false });
    });
    return propio;
  }

  // ---------- El Museo: la música suena desde la entrada ----------
  /** Pasa la canción de un <audio> a otro en el mismo segundo, sin que se corte. */
  async function pasarA(nuevo) {
    const viejo = audio, track = currentTrack();
    if (viejo === nuevo) return true;
    const sonando = viejo && !viejo.paused;
    if (track && viejo?.src) {
      nuevo.src = urlPara(nuevo, track);
      nuevo.muted = state.muted;
      nuevo.volume = volumenPara(nuevo);
      const fuente = nuevo.src;
      try {
        await new Promise((listo, falla) => {
          nuevo.addEventListener('loadedmetadata', listo, { once: true });
          nuevo.addEventListener('error', falla, { once: true });
        });
        nuevo.currentTime = viejo.currentTime;
        if (sonando) await nuevo.play();
      } catch (e) {
        if (e?.type === 'error' && nuevo === sala?.audio) sala.rota = true;
        return false;
      }
      // mientras cargaba pudo cambiar la canción o detenerse
      if (audio !== viejo || nuevo.src !== fuente || currentTrack() !== track) { nuevo.pause(); return false; }
      if (sonando && viejo.paused) nuevo.pause();
      if (Math.abs(nuevo.currentTime - viejo.currentTime) > 0.15) nuevo.currentTime = viejo.currentTime;
    }
    audio = nuevo;
    viejo?.pause();
    return true;
  }

  const tactil = () => !matchMedia('(hover: hover) and (pointer: fine)').matches;
  function abrirAudio() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    // en teléfono y tablet guarda más sonido por adelantado, para que no se corte si el procesador se ocupa
    if (Ctx) ctx ||= new Ctx({ latencyHint: tactil() ? 0.18 : 'playback' });
    return ctx;
  }

  let intento = null;
  /** Entra a la sala de sonido. Sin un gesto del visitante el navegador puede negarse: se intenta otra vez con el siguiente. */
  function entrarASala() {
    enSala = true;
    intento ||= (async () => {
      if (!abrirAudio()) return;
      if (!sala) {
        const { crearEco } = await import('./museo/eco.ts');
        const propio = crearAudio();
        sala = { audio: propio, eco: crearEco(ctx, ctx.createMediaElementSource(propio), ctx.destination, tactil()) };
      }
      await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 400))]);
      if (ctx.state !== 'running' || !enSala) return;
      sala.eco.mover(lugar.lejos, lugar.mirada, lugar.largo, 0);
      await pasarA(sala.audio);
      if (!enSala) await salirDeSala();
    })().catch(() => {}).finally(() => { intento = null; });
    return intento;
  }

  /** Vuelve al sonido normal. */
  async function salirDeSala(fallo = false) {
    enSala = fallo;
    if (!fallo) lugar = { lejos: 0, mirada: 0, largo: 1 };
    if (sala && audio === sala.audio) {
      sala.eco.mover(lugar.lejos, lugar.mirada, lugar.largo);
      if (fallo) { audio = directo ||= crearAudio(); load(state.collectionId, state.index, { autoplay: state.isPlaying || state.isLoading, startAt: state.time }); }
      else await pasarA(directo ||= crearAudio());
    }
    if (fallo && sala) sala.rota = true;
    if (directo) directo.volume = volumenPara(directo);
    if (!enMuseo.listo) ctx?.suspend();
  }

  const enMuseo = {
    get listo() { return !!sala && audio === sala.audio; },
    entrar() { if (!sala?.rota && !this.listo) entrarASala(); else enSala = true; },
    salir() { return salirDeSala(); },
    /** Para los pasos: el mismo audio de la música. Hay que pedirlo desde un toque o una tecla. */
    abrir: abrirAudio,
    /** Si la música no lo está usando, el audio descansa. */
    descansar() { if (!this.listo && !intento) ctx?.suspend(); },
    /** lejos: piezas desde la entrada. mirada: -1 izquierda, 0 al frente, 1 derecha. largo: piezas de todo el pasillo. */
    mover(lejos, mirada, largo) {
      if (Math.abs(lejos - lugar.lejos) + Math.abs(mirada - lugar.mirada) < 0.12) return; // no se oiría, y moverlo cuesta
      lugar = { lejos, mirada, largo };
      if (this.listo) sala.eco.mover(lejos, mirada, largo);
      else if (directo) directo.volume = volumenPara(directo);
    },
  };

  function load(collectionId, index, { autoplay = true, startAt = 0 } = {}) {
    const list = TRACKS[collectionId];
    if (!list || !list[index]) return;
    const changedCollection = collectionId !== state.collectionId;
    set({ collectionId, index, time: startAt, duration: 0, error: null, isLoading: autoplay });
    if (changedCollection && state.shuffle) order = shuffled(list.length, index);
    const a = getAudio();
    a.src = urlPara(a, list[index]);
    a.volume = volumenPara(a);
    a.muted = state.muted;
    pendingSeek = startAt > 0 ? startAt : null;
    updateMediaSession();
    if (autoplay) play();
    persist(true);
  }

  function play() {
    if (!state.collectionId) return;
    const a = getAudio();
    if (!a.src) { load(state.collectionId, state.index, { autoplay: true, startAt: state.time }); return; }
    // Si hay un video sonando en la página, la música le cede el paso (y viceversa).
    window.dispatchEvent(new CustomEvent('cueva:music-play'));
    a.play().catch((err) => {
      if (err?.name !== 'AbortError') set({ isPlaying: false, isLoading: false });
    });
  }

  function pause() { audio?.pause(); }
  function toggle() { state.isPlaying ? pause() : play(); }

  function shuffled(length, first) {
    const rest = [...Array(length).keys()].filter((i) => i !== first);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    return [first, ...rest];
  }

  function neighbour(step) {
    const n = tracks().length;
    if (!n) return null;
    if (state.shuffle && order) {
      const pos = order.indexOf(state.index);
      const nextPos = pos + step;
      if (nextPos < 0 || nextPos >= n) return state.repeat === 'all' ? order[(nextPos + n) % n] : null;
      return order[nextPos];
    }
    const next = state.index + step;
    if (next < 0 || next >= n) return state.repeat === 'all' || step < 0 ? (next + n) % n : null;
    return next;
  }

  function next() {
    const i = neighbour(1);
    if (i == null) { pause(); return; }
    load(state.collectionId, i, { autoplay: true });
  }

  function prev() {
    if ((audio?.currentTime || 0) > 3) { seek(0); return; }
    const i = neighbour(-1);
    if (i != null) load(state.collectionId, i, { autoplay: true });
  }

  function onEnded() {
    if (state.repeat === 'one') { seek(0); play(); return; }
    next();
  }

  function seek(seconds) {
    const a = getAudio();
    if (!isFinite(seconds)) return;
    if (a.readyState >= 1) a.currentTime = Math.max(0, Math.min(seconds, a.duration || seconds));
    else pendingSeek = seconds;
    set({ time: seconds });
  }

  function setVolume(v) {
    const volume = Math.max(0, Math.min(1, v));
    set({ volume, muted: volume === 0 ? state.muted : false });
    if (audio) { audio.volume = volumenPara(audio); audio.muted = state.muted; }
    persist(true);
  }

  function toggleMute() {
    const muted = !state.muted;
    if (audio) audio.muted = muted;
    set({ muted });
    persist(true);
  }

  function toggleShuffle() {
    const shuffle = !state.shuffle;
    order = shuffle ? shuffled(tracks().length, state.index) : null;
    set({ shuffle });
    persist(true);
  }

  function cycleRepeat() {
    const repeat = { off: 'all', all: 'one', one: 'off' }[state.repeat];
    set({ repeat });
    persist(true);
  }

  function stop() {
    pause();
    if (audio) { audio.removeAttribute('src'); audio.load(); }
    set({ ...initialState, volume: state.volume, muted: state.muted });
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
  }

  // ---------- Controles del sistema (pantalla de bloqueo, auriculares) ----------
  function updateMediaSession() {
    if (!('mediaSession' in navigator)) return;
    const t = currentTrack();
    if (!t) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: t.title,
      artist: t.artist,
      album: t.album,
      artwork: t.cover ? [{ src: portada(t.cover), sizes: '640x640', type: 'image/jpeg' }] : [],
    });
  }

  function updatePositionState() {
    if (!('mediaSession' in navigator) || !audio?.duration || !navigator.mediaSession.setPositionState) return;
    try {
      navigator.mediaSession.setPositionState({ duration: audio.duration, position: audio.currentTime, playbackRate: 1 });
    } catch {}
  }

  function setupGlobalControls() {
    if ('mediaSession' in navigator) {
      const ms = navigator.mediaSession;
      const handlers = {
        play, pause,
        previoustrack: prev,
        nexttrack: next,
        seekbackward: () => seek(state.time - 10),
        seekforward: () => seek(state.time + 10),
        seekto: (d) => seek(d.seekTime),
      };
      for (const [action, fn] of Object.entries(handlers)) {
        try { ms.setActionHandler(action, fn); } catch {}
      }
    }

    // Atajos de teclado (estilo YouTube) — nunca interfieren con la escritura.
    window.addEventListener('keydown', (e) => {
      if (!state.collectionId || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target;
      if (el?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const key = e.key.toLowerCase();
      const actions = {
        k: toggle,
        j: () => seek(state.time - 10),
        l: () => seek(state.time + 10),
        n: next,
        p: prev,
        m: toggleMute,
      };
      if (actions[key]) { e.preventDefault(); actions[key](); }
    });

    // Botones "reproducir esta canción" en cualquier página: <button data-cueva-play="vol2" data-index="4">
    document.addEventListener('click', (e) => {
      const btn = e.target.closest?.('[data-cueva-play]');
      if (!btn) return;
      e.preventDefault();
      const id = btn.getAttribute('data-cueva-play');
      const index = Number(btn.getAttribute('data-index') || 0);
      if (state.collectionId === id && state.index === index) toggle();
      else load(id, index, { autoplay: true });
    });

    // Un video que empieza a sonar pausa la música.
    window.addEventListener('cueva:pause-music', pause);
    window.addEventListener('pagehide', () => persist(true));
  }

  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!saved) return;
      set({ volume: saved.volume ?? 1, muted: !!saved.muted, shuffle: !!saved.shuffle, repeat: saved.repeat || 'off' });
      if (saved.collectionId && TRACKS[saved.collectionId]?.[saved.index]) {
        // Restauramos sin reproducir: los navegadores exigen un clic para sonar.
        set({ collectionId: saved.collectionId, index: saved.index, time: saved.time || 0 });
        if (saved.shuffle) order = shuffled(TRACKS[saved.collectionId].length, saved.index);
        updateMediaSession();
      }
    } catch {}
  }

  if (isBrowser) {
    restore();
    setupGlobalControls();
  }

  return {
    getState: () => state,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    currentTrack,
    load, play, pause, toggle, next, prev, seek, setVolume, toggleMute, toggleShuffle, cycleRepeat, stop, enMuseo,
  };
}

// Singleton a prueba de recargas de módulo
export const player = isBrowser
  ? (window.__cuevaPlayer ||= createPlayer())
  : createPlayer();

export function formatTime(sec) {
  if (!isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
