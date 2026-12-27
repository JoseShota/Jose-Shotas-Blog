// La cruz de flechas para teléfono y tablet: se mantiene apretada, igual que las flechas del
// teclado en laptop. El dedo puede resbalar de una flecha a otra sin levantarse, y en la
// esquina entre dos apretan las dos: se camina volteando.

const TOQUE = 180;  // un toque rápido cuenta al menos estos milisegundos, para que se note
const ALCANCE = 40; // píxeles alrededor de una flecha que todavía cuentan como suya

/** alApretar recibe las flechas que están apretadas ('ArrowUp', 'ArrowLeft'…); vacío al soltar. */
export function crearCruz(cruz: HTMLElement, alApretar: (flechas: string[]) => void, signal: AbortSignal) {
  const botones = [...cruz.querySelectorAll<HTMLElement>('[data-flecha]')];
  let dedo: number | null = null, desde = 0, soltar = 0, apretadas = '', lugares: DOMRect[] = [];

  const apretar = (cuales: HTMLElement[]) => {
    const flechas = cuales.map((b) => b.dataset.flecha!);
    if (flechas.join() === apretadas) return;
    apretadas = flechas.join();
    for (const b of botones) b.classList.toggle('is-on', cuales.includes(b));
    alApretar(flechas);
  };
  /** Las flechas bajo el dedo: la que toca o, si cae afuera, la más cercana; las dos si quedan casi a la par. */
  const bajo = (e: PointerEvent) => {
    const lejos = lugares.map((r) => Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom)));
    const menor = Math.min(...lejos);
    return menor > ALCANCE ? [] : botones.filter((_, i) => lejos[i] <= menor + (menor && 8));
  };
  const terminar = (espera = 0) => {
    dedo = null;
    clearTimeout(soltar);
    if (espera > 0) soltar = window.setTimeout(() => apretar([]), espera); else apretar([]);
  };

  cruz.addEventListener('pointerdown', (e) => {
    if (dedo !== null || e.button) return;
    e.preventDefault();
    clearTimeout(soltar);
    lugares = botones.map((b) => b.getBoundingClientRect());
    const cuales = bajo(e);
    if (!cuales.length) return;
    dedo = e.pointerId; desde = performance.now();
    cruz.setPointerCapture(dedo);
    apretar(cuales);
  }, { signal });
  cruz.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dedo) return;
    const cuales = bajo(e);
    if (cuales.length) apretar(cuales); // si el dedo se sale un poco, sigue la última
  }, { signal });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    cruz.addEventListener(ev, (e) => { if (e.pointerId === dedo) terminar(desde + TOQUE - performance.now()); }, { signal });
  }
  // con lector de pantalla o teclado no hay dedo que mantener: cada activación da un paso
  cruz.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-flecha]');
    if (!b || e.detail > 0) return;
    apretar([b]);
    terminar(3 * TOQUE);
  }, { signal });
  // ni el menú de mantener apretado ni el deslizar de la sala
  cruz.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  cruz.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true, signal });

  return { soltar: () => terminar() };
}
