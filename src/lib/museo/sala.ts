// Une la sala: mide la pantalla, cuelga las piezas y conecta la página,
// los botones, el teclado y el dedo con el recorrido.
//
// La fluidez va primero: mientras la cámara camina solo se mueven la escena y las
// paredes. Lo que cuesta (fotos nítidas, resolución, avisos) espera a que se detenga.
import { crearParedes, despierta, type Marco, type Vista } from './paredes';
import { crearRecorrido, type Plano } from './recorrido';
import { crearCruz } from './cruz';
import type { Color, Pieza } from './pieza';

const PANTALLA_APAGADA: Color = [0.12, 0.3, 0.33];
const CUADRO_LIBRE = 5; // milisegundos que las paredes pueden usar de cada cuadro
const ESCALA_MINIMA = 0.5;
const CERCA = 7;  // piezas colgadas a cada lado del visitante; más allá, el pasillo ya está oscuro
const PENUMBRA = 0.3; // cuánto se ve una pieza con su lámpara dormida
const PACIENCIA = 1200; // milisegundos que la entrada espera a sus primeras fotos antes de prender la luz
const LEJOS = 22; // de aquí en adelante no se camina todo el tramo: se cierra la luz y se abre casi al llegar

type Avisos = {
  /** Dónde va el visitante (en piezas desde la entrada), hacia dónde mira (-1 a 1) y qué tan largo es el pasillo. */
  alMover(lejos: number, mirada: number, largo: number): void;
  /** Empezó a caminar. */
  alAndar(): void;
  /** Un pie tocó el piso: cuál (0 o 1) y qué tan fuerte (0 a 1). */
  alPisar(pie: number, fuerza: number): void;
};

export function iniciarSala(hall: HTMLElement, { alMover, alAndar, alPisar }: Avisos): () => void {
  const $ = <T extends Element = HTMLElement>(s: string) => hall.querySelector<T>(s)!;
  const t = JSON.parse(hall.dataset.textos!) as Record<string, string>;
  const museo = hall.closest<HTMLElement>('[data-museo]')!;

  const { piezas, colores } = JSON.parse(museo.querySelector('[data-piezas]')!.textContent!) as { piezas: Pieza[]; colores: (Color | null)[] };
  const marcos = [...hall.querySelectorAll<HTMLElement>('[data-piece]')];

  const paredes = crearParedes($<HTMLCanvasElement>('.hall-room'));
  if (!paredes) {
    // sin WebGL no hay sala: se queda el mazo
    museo.dataset.vista = 'mazo';
    museo.dataset.sinSala = '';
    return () => {};
  }

  const view = $('.hall-view'), scene = $('.hall-scene'), front = $('.hall-front'), track = $('.hall-track'), velo = $('.hall-velo');
  const intro = $('.hall-intro'), fin = $('.end-marker'), aviso = $('[data-aviso]');
  const principal = $<HTMLButtonElement>('[data-principal]');
  const antes = $<HTMLButtonElement>('[data-step="-1"]'), despues = $<HTMLButtonElement>('[data-step="1"]');
  const cruz = $('.hud-cruz');
  const cabecera = document.querySelector<HTMLElement>('.site-header');
  const vistas = museo.querySelector<HTMLElement>('.vistas');

  const calma = matchMedia('(prefers-reduced-motion: reduce)');
  const alta = matchMedia('(max-aspect-ratio: 17/20)');
  const laptop = matchMedia('(hover: hover) and (pointer: fine)'); // camina con el teclado; teléfono y tablet, con la cruz
  const rec = crearRecorrido(() => calma.matches);
  const ctl = new AbortController();
  const oir = <K extends keyof WindowEventMap>(ev: K | string, f: (e: any) => void, op: AddEventListenerOptions = {}) =>
    window.addEventListener(ev as string, f, { ...op, signal: ctl.signal });

  // ---------------------------------------------------------------- Medidas
  let plano: Plano, vista: Vista, k = 1, tramo = 500, listo = false;
  let marcoDe = (_i: number): Marco => ({ y: 0, w: 0, h: 0, lampara: 0 }); // el marco de una pieza, con la forma de su obra
  let situar = (_i: number) => {}, medida = 0; // cuelga una pieza en su lugar, con las medidas de esta pantalla
  let escala = 0; // píxeles de pared por píxel de página; 0 = falta medir la tarjeta de video

  const medir = () => {
    const vw = view.clientWidth, vh = view.clientHeight, visible = front.clientHeight;
    if (!vw || !visible) return false; // oculta: se está viendo el mazo
    const esAlta = alta.matches, bajita = visible < (esAlta ? 600 : 480);
    const musica = document.querySelector('.gp') ? 60 : 0;
    const conCruz = !laptop.matches && !calma.matches;
    hall.classList.toggle('con-cruz', conCruz);
    const arriba = esAlta ? (bajita ? 62 : 76) : bajita ? 16 : 60;
    const abajo = (esAlta ? (bajita ? 84 : 98) + (conCruz ? 40 : 0) : bajita ? 76 : 92) + musica;
    const libre = Math.max(180, visible - arriba - abajo);
    const cy = arriba + libre / 2;

    // todas las piezas comparten escala; cada una se ve completa, tan grande como quepa en su espacio
    let mitad: number, piso: number, techo: number, ancho: number, altoMax: number;
    let alturaDe = (_h: number) => 0;
    if (esAlta) {
      k = Math.min((vw * 0.87) / 640, libre / (bajita ? 740 : 700), 2);
      const alto = libre / k, margen = bajita ? 12 : 36;
      const letra = Math.min(21, Math.max(14, k * 26)), cedula = (letra * 8.2 + 44) / k;
      ancho = 640;
      altoMax = Math.min(700, Math.max(320, alto - cedula - 28 - 2 * margen));
      alturaDe = (h) => -Math.min(alto / 2 - h / 2 - margen, 280);
      mitad = 450;
      piso = Math.min(640, Math.max(480, alto / 2 + 40));
      techo = -piso;
    } else {
      k = Math.min(Math.min(vw * 0.78, vw - 200) / 1060, libre / 430, 2);
      ancho = 620;
      altoMax = Math.min(550, libre / k / 1.12);
      mitad = 650; piso = 340; techo = -430;
    }
    marcoDe = (i) => {
      const obra = piezas[i].imagenes?.[0] ?? { w: 16, h: 9 };
      const canto = 2 * (11 + 2 / k); // el margen y el borde del marco (.piece-frame)
      const w = Math.min(ancho, (altoMax - canto) * obra.w / obra.h + canto);
      const h = (w - canto) * obra.h / obra.w + canto;
      return { y: alturaDe(h), w, h, lampara: esAlta ? 150 : 42 + w * 0.36 };
    };
    const paso = esAlta ? 1000 : 950, primera = esAlta ? 1250 : 1400;
    plano = {
      mitad, piso, techo, dx: esAlta ? 0 : 220, paso, primera, inicio: -700,
      piezas: marcos.length, fin: primera + (marcos.length - 1) * paso + 1700,
      distancia: esAlta ? 800 : 1050, giro: esAlta ? 76 : 68,
    };
    vista = { w: vw, h: vh, cx: vw / 2, cy, foco: plano.distancia * k };

    hall.style.setProperty('--k', String(k));
    museo.style.setProperty('--cabecera', `${cabecera?.offsetHeight ?? 0}px`);
    museo.style.setProperty('--letrero', `${(cabecera?.offsetHeight ?? 0) + (vistas?.offsetHeight ?? 0)}px`);
    view.style.perspective = `${vista.foco}px`;
    view.style.perspectiveOrigin = `50% ${cy}px`;
    scene.style.top = `${cy}px`;

    const px = (n: number) => `${n * k}px`;
    situar = (i) => {
      const el = marcos[i], lado = i % 2 === 0 ? 1 : -1, marco = marcoDe(i);
      el.style.setProperty('--w', marco.w.toFixed(2));
      el.style.setProperty('--h', marco.h.toFixed(2));
      el.style.transform = `translate3d(${px(lado * (mitad - 4))}, ${px(esAlta ? marco.y - marco.h / 2 : 0)}, ${px(-(primera + i * paso))}) rotateY(${-lado * 90}deg) translate(-50%, ${esAlta ? '0' : '-50%'})`;
      // cuántas líneas caben en la cédula sin tocar el piso ni los controles
      const cedula = el.querySelector<HTMLElement>('.piece-label')!;
      const p = cedula.querySelector('p')!, mas = cedula.querySelector<HTMLElement>('.piece-more')!;
      const alto = esAlta ? libre - (marco.y + libre / k / 2 + marco.h / 2 + 28) * k - 14 : Math.min(libre, piso * 2 * k - 30) * 0.92;
      const renglon = parseFloat(getComputedStyle(p).lineHeight);
      mas.hidden = true;
      p.style.setProperty('--lineas', '99');
      const sobra = cedula.offsetHeight - alto;
      if (sobra > 0) {
        mas.hidden = false;
        p.style.setProperty('--lineas', String(Math.max(1, Math.floor((p.offsetHeight - (cedula.offsetHeight - alto)) / renglon))));
        if (p.scrollHeight <= p.clientHeight + 2) mas.hidden = true; // cabía entero sin el botón
      }
    };
    medida++;
    colgadas.forEach((i) => { situar(i); situada[i] = medida; });
    fin.style.transform = `translate3d(0, 0, ${px(-plano.fin + 4)}) translate(-50%, -50%)`;

    rec.usar(plano);
    // la primera vez mide qué tan rápida es la tarjeta de video y dibuja solo lo que alcanza a mover
    const primeraVez = !escala;
    if (primeraVez) escala = Math.min(window.devicePixelRatio || 1, 1.5);
    escala = Math.min(escala, Math.sqrt(1.6e6 / (vw * vh)));
    paredes.ajustar(plano, vista, escala);
    if (primeraVez) bajarEscala(Math.sqrt(CUADRO_LIBRE / paredes.cronometrar({ x: 0, y: 0, d: 0, yaw: 0, luz: 0 })));
    tramo = Math.round(Math.min(visible, 900) * 0.62);
    track.style.height = `calc(${rec.ultima * tramo}px + 100vh)`;
    track.style.height = `calc(${rec.ultima * tramo}px + 100lvh)`;
    return true;
  };

  const bajarEscala = (factor: number) => {
    if (factor >= 1 || escala <= ESCALA_MINIMA) return;
    escala = Math.max(ESCALA_MINIMA, escala * factor);
    paredes.ajustar(plano, vista, escala);
  };

  // ---------------------------------------------------------------- Cuadro por cuadro
  let raf = 0, ultimo = 0, actual = -1, lentos = 0, cuadros = 0, dentro = false, andando = false, pisadas = 0;

  // Solo están colgadas las piezas cercanas; las demás esperan ocultas y no le cuestan nada
  // al navegador, así que la sala camina igual con 20 piezas que con 500.
  const colgadas = new Set<number>(marcos.flatMap((el, i) => (el.hidden ? [] : [i])));
  const situada: number[] = [], opacidad: number[] = [];
  let centro = -99;
  const colgar = (s: number) => {
    const c = Math.round(s) - 1;
    if (c === centro) return;
    centro = c;
    for (const i of colgadas) if (Math.abs(i - c) > CERCA) { marcos[i].hidden = true; colgadas.delete(i); }
    for (let i = Math.max(0, c - CERCA); i <= Math.min(marcos.length - 1, c + CERCA); i++) {
      if (colgadas.has(i)) continue;
      marcos[i].hidden = false;
      colgadas.add(i);
      if (situada[i] !== medida) { situar(i); situada[i] = medida; }
    }
    for (let i = Math.max(0, c - 15); i <= Math.min(marcos.length - 1, c + 15); i++) paredes.vestir(i, marcoDe(i), colores[i] ?? PANTALLA_APAGADA);
    paredes.estrenar();
  };

  const pintar = () => {
    const c = rec.camara(), s = rec.s;
    colgar(s);
    paredes.dibujar(c);
    scene.style.transform = `translateZ(${vista.foco}px) rotateY(${c.yaw}rad) translate3d(${-c.x * k}px, ${-c.y * k}px, ${c.d * k}px)`;

    const co = Math.cos(c.yaw), se = Math.sin(c.yaw);
    colgadas.forEach((i) => {
      const el = marcos[i], fondo = plano.primera + i * plano.paso;
      const x = (i % 2 === 0 ? 1 : -1) * plano.mitad - c.x, d = fondo - c.d;
      const z = x * se + d * co, borde = z + 640 * Math.abs(co);
      // Detrás de la cámara o muy lejos se apagan, sin salir del orden de lectura; el navegador
      // no dibuja lo apagado. Las que duermen quedan en penumbra hasta que su lámpara despierta.
      // Va por escalones para no tocar el estilo en cada cuadro.
      const luz = PENUMBRA + (1 - PENUMBRA) * despierta(fondo, c, plano.paso);
      const o = borde < 40 ? 0 : Math.round(20 * luz * Math.min(1, Math.max(0, (5200 - z) / 3800))) / 20;
      if (opacidad[i] === o) return;
      opacidad[i] = o;
      el.style.opacity = String(o);
      el.style.pointerEvents = o ? '' : 'none';
    });
    if (dentro !== s > 0.12) {
      dentro = s > 0.12;
      intro.classList.toggle('is-off', dentro);
      hall.classList.toggle('is-inside', dentro);
      document.body.classList.toggle('en-sala', dentro);
    }
    if (andando !== rec.andando) {
      andando = rec.andando;
      hall.classList.toggle('en-camino', andando); // los botones se esconden mientras camina
      if (andando) { alAndar(); prender(); } else soltarBoton();
    }
    if (pisadas !== rec.pisadas) { pisadas = rec.pisadas; alPisar(pisadas % 2, rec.fuerza); }
    if (destino() !== actual) llegar(destino());
    alMover(s, Math.sin(c.yaw) / Math.sin(plano.giro * Math.PI / 180), rec.ultima);
  };

  /** Cambió la parada a la que va: actualiza los botones y lo que se carga. */
  const llegar = (n: number) => {
    marcos[actual - 1]?.classList.remove('is-current');
    marcos[n - 1]?.classList.add('is-current');
    actual = n;
    const pieza = piezas[n - 1];
    hall.classList.toggle('is-entry', n === 0);
    hall.classList.toggle('is-end', n === rec.ultima);
    principal.textContent = pieza ? (pieza.tipo === 'video' ? `▶ ${t.watch}` : t.post) : n === 0 ? t.enter : `↑ ${t.restart}`;
    pieza ? principal.setAttribute('aria-label', `${pieza.tipo === 'video' ? t.watch : t.post}: ${pieza.titulo}`) : principal.removeAttribute('aria-label');
    // en la entrada y al final sobra una flecha: se retira y el foco pasa al botón principal
    for (const [b, fuera] of [[antes, n === 0], [despues, n === 0 || n === rec.ultima]] as const) {
      if (fuera && document.activeElement === b) principal.focus({ preventScroll: true });
      b.classList.toggle('is-off', fuera);
    }
    // las fotos que siguen se piden antes de llegar
    marcos.slice(Math.max(0, n - 4), n + 4).forEach((el) => { el.querySelector('img')!.loading = 'eager'; });
  };
  const descripcion = (n: number) => {
    const p = piezas[n - 1];
    return p ? `${t.piece} ${n} ${t.of} ${piezas.length}: ${p.titulo}` : n === 0 ? t.entrance : t.exit;
  };

  // La miniatura chica carga al instante; la de alta resolución la reemplaza ya que te detuviste enfrente.
  const mejoradas = new Set<number>();
  const nitidez = async (i: number) => {
    if (!piezas[i] || mejoradas.has(i)) return;
    mejoradas.add(i);
    const img = marcos[i].querySelector('img')!, hd = new Image();
    hd.src = piezas[i].imagenes?.[0].src ?? `https://i.ytimg.com/vi/${piezas[i].id}/maxresdefault.jpg`;
    await hd.decode().catch(() => {});
    if (hd.naturalWidth > Math.max(640, img.naturalWidth)) img.src = hd.src; // YouTube responde 120 px cuando no existe
  };

  const cuadro = (ahora: number) => {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0.001, (ahora - ultimo) / 1000));
    if (ultimo && ahora - ultimo < 200) { cuadros++; if (ahora - ultimo > 24) lentos++; }
    const sigue = rec.avanzar(dt);
    pintar();
    if (sigue) { ultimo = ahora; raf = requestAnimationFrame(cuadro); } else { ultimo = 0; reposar(); }
  };
  const despertar = () => {
    if (raf || !listo) return;
    ultimo = ultimo || performance.now() - 16;
    raf = requestAnimationFrame(cuadro);
  };

  // ---------------------------------------------------------------- Caminar
  let reposo = 0, dedo = false, espera = 0, anunciado = 0, puesto = -9;
  let pendiente: number | null = null; // la parada a la que va mientras se cierra la luz
  const destino = () => pendiente ?? rec.destino;

  // La página se pone de una vez en su lugar; la cámara hace el camino
  const ponerPagina = (s: number) => {
    puesto = Math.round(s * tramo);
    reposo = s;
    if (Math.abs(window.scrollY - puesto) > 1) window.scrollTo({ top: puesto, behavior: 'instant' });
  };

  const ir = (a: number) => {
    const n = Math.min(rec.ultima, Math.max(0, a));
    clearTimeout(espera);
    if (pendiente !== null) pendiente = n;
    else if (Math.abs(n - rec.s) > LEJOS && !calma.matches) {
      pendiente = n;
      velo.animate({ opacity: [0, 1] }, { duration: 140, fill: 'forwards' }).onfinish = (e) => {
        (e.target as Animation).cancel();
        velo.animate({ opacity: [1, 0] }, { duration: 260 });
        if (ctl.signal.aborted || pendiente === null) return; // la pantalla cambió de tamaño y ya está en su lugar
        const a = pendiente;
        pendiente = null;
        rec.saltar(a - 2.4 * Math.sign(a - rec.s));
        rec.ir(a);
        despertar();
      };
    } else rec.ir(n);
    ponerPagina(n);
    despertar();
  };
  const vecina = (dir: number) => (pendiente === null ? rec.vecina(dir) : pendiente + dir);
  const paso = (dir: number) => ir(vecina(dir));

  // Al terminar de moverse: avisa al lector de pantalla
  const reposar = () => {
    if (pendiente !== null) return;
    if (Math.abs(window.scrollY - rec.s * tramo) > 1) ponerPagina(rec.s); // venía a pie: la página lo alcanza
    const n = destino();
    // si el camino fue a tirones, las paredes bajan de resolución antes del siguiente
    if (cuadros > 20 && lentos / cuadros > 0.2) bajarEscala(0.8);
    lentos = cuadros = 0;
    nitidez(n - 1);
    if (n !== anunciado) { anunciado = n; aviso.textContent = descripcion(n); }
  };

  // Al soltar la página entre dos piezas, la cámara termina el paso en la dirección que llevaba
  const acomodar = () => {
    if (dedo || rec.viajando || rec.aPie || calma.matches || !listo) return;
    const s = window.scrollY / tramo, avance = s - reposo;
    if (Math.abs(s - Math.round(s)) < 0.015) { reposo = Math.round(s); return; }
    ir(Math.abs(avance) < 0.1 ? reposo : avance > 0 ? Math.ceil(s - 0.1) : Math.floor(s + 0.1));
  };
  const alDeslizar = () => {
    if (!listo) return;
    if (Math.abs(window.scrollY - puesto) < 2) return; // es nuestro propio salto
    puesto = -9;
    const s = window.scrollY / tramo;
    if (Math.abs(s - rec.s) > LEJOS) rec.saltar(s);
    rec.seguir(s);
    clearTimeout(espera);
    espera = window.setTimeout(acomodar, 110);
    despertar();
  };
  oir('scroll', alDeslizar, { passive: true });

  // ---------------------------------------------------------------- Botones y piezas
  // El botón con el que vas caminando se queda a la vista, para poder seguir tocándolo
  const soltarBoton = () => { for (const b of [antes, despues, cruz]) b.classList.remove('en-uso'); };
  const abrir = (i: number, reproducir: boolean) =>
    window.dispatchEvent(new CustomEvent('museo:abrir', { detail: { pieza: piezas[i], reproducir } }));

  hall.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    const boton = el.closest<HTMLElement>('[data-step], [data-ir], [data-principal], [data-open]');
    if (!boton) return;
    if (boton.dataset.step) { soltarBoton(); boton.classList.add('en-uso'); return paso(Number(boton.dataset.step)); }
    if (boton.dataset.ir) { ir(Number(boton.dataset.ir)); principal.focus({ preventScroll: true }); return; }
    if (boton === principal) {
      const n = destino();
      if (n === 0) return ir(1);
      if (n < rec.ultima) return abrir(n - 1, true);
      return ir(0);
    }
    const i = Number(boton.dataset.open);
    // de lejos, el clic te lleva a la pieza; de frente (o con teclado), la abre
    if (e.detail > 0 && (destino() !== i + 1 || (rec.aPie && Math.abs(rec.s - i - 1) > 0.8))) return ir(i + 1);
    abrir(i, !('leer' in boton.dataset));
  }, { signal: ctl.signal });

  hall.addEventListener('focusin', (e) => {
    const boton = (e.target as HTMLElement).closest<HTMLElement>('[data-open]');
    if (boton?.matches(':focus-visible') && destino() !== Number(boton.dataset.open) + 1) ir(Number(boton.dataset.open) + 1);
  }, { signal: ctl.signal });

  // ---------------------------------------------------------------- Teclado
  oir('keydown', (e: KeyboardEvent) => {
    if (!listo || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
    const en = e.target as HTMLElement;
    if (en.closest?.('input, textarea, select, dialog, .gp, details[open]')) return;
    const dir: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 };
    if (e.key === 'Tab') hall.classList.remove('en-camino'); // quien busca un botón lo encuentra
    if (e.key === 'Shift') return pulsar(e, true);
    if (e.key.startsWith('Arrow') && laptop.matches && !calma.matches) {
      e.preventDefault();
      return pulsar(e, true);
    }
    if (e.key === 'Enter' && en === document.body) {
      e.preventDefault(); // si no, el mismo Enter aprieta el botón de cerrar de la ventana que se abre
      return principal.click();
    }
    let a: number | null = e.key in dir ? vecina(dir[e.key]) : e.key === 'Home' ? 0 : e.key === 'End' ? rec.ultima : null;
    if (e.key === ' ' && !en.closest?.('button, a, summary')) a = vecina(e.shiftKey ? -1 : 1);
    if (a === null) return;
    e.preventDefault();
    if (e.repeat && rec.viajando) return; // con la tecla apretada, camina pieza por pieza
    ir(a);
  });

  // Se camina a pie mientras las flechas estén apretadas, las del teclado o las de la cruz: arriba
  // y abajo avanzan, los lados giran la vista (se queda donde la sueltes) y Shift apura el paso.
  const pulsadas = new Set<string>();
  const andarAPie = () => {
    if (pendiente !== null) return;
    clearTimeout(espera);
    const hay = (t: string) => Number(pulsadas.has(t));
    rec.voltear(hay('ArrowRight') - hay('ArrowLeft'));
    rec.caminar(hay('ArrowUp') - hay('ArrowDown'), !!hay('Shift'));
    despertar();
  };
  const pulsar = (e: KeyboardEvent, abajo: boolean) => {
    if (abajo ? pulsadas.has(e.key) : !pulsadas.delete(e.key)) return;
    if (abajo) pulsadas.add(e.key);
    // caminando, Enter abre la pieza que tienes a la vista
    if (abajo && e.key !== 'Shift' && document.activeElement !== principal && hall.contains(document.activeElement)) principal.focus({ preventScroll: true });
    andarAPie();
  };
  const deLaCruz = crearCruz(cruz, (flechas) => {
    pulsadas.clear();
    flechas.forEach((f) => pulsadas.add(f));
    if (flechas.length) { soltarBoton(); cruz.classList.add('en-uso'); }
    andarAPie();
  }, ctl.signal);
  const soltarTeclas = () => {
    if (!pulsadas.size) return;
    deLaCruz.soltar();
    pulsadas.clear();
    andarAPie();
  };
  oir('keyup', (e: KeyboardEvent) => pulsar(e, false));
  oir('blur', soltarTeclas);
  oir('museo:abrir', soltarTeclas);
  // la rueda retoma el paseo desde donde te quedaste a pie
  oir('wheel', () => { if (rec.aPie && !pulsadas.size) ponerPagina(rec.s); }, { passive: true });

  // ---------------------------------------------------------------- Dedo: deslizar a los lados también camina
  let x0 = 0, y0 = 0;
  hall.addEventListener('touchstart', (e) => {
    dedo = true;
    if (rec.aPie) ponerPagina(rec.s); // deslizar retoma el paseo desde donde te quedaste a pie
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
  }, { passive: true, signal: ctl.signal });
  for (const ev of ['touchend', 'touchcancel'] as const) {
    oir(ev, (e: TouchEvent) => {
      if (!dedo) return;
      dedo = e.touches.length > 0;
      const c = e.changedTouches[0], dx = c.clientX - x0, dy = c.clientY - y0;
      if (ev === 'touchend' && Math.abs(dx) > 45 && Math.abs(dx) > 1.6 * Math.abs(dy)) return paso(dx < 0 ? 1 : -1);
      clearTimeout(espera);
      espera = window.setTimeout(acomodar, 130);
    }, { passive: true });
  }

  // ---------------------------------------------------------------- Laptop: dos dedos a los lados
  let empuje = 0, candado = false, suelta = 0;
  hall.addEventListener('wheel', (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault(); // si no, el navegador regresa de página
    clearTimeout(suelta);
    suelta = window.setTimeout(() => { empuje = 0; candado = false; }, 110);
    empuje += e.deltaX;
    if (!candado && Math.abs(empuje) > 40) { candado = true; paso(empuje > 0 ? 1 : -1); }
  }, { passive: false, signal: ctl.signal });

  // ---------------------------------------------------------------- Arranque y cambios de tamaño
  // La sala se arma a oscuras. La luz se prende una sola vez, ya con la letra y las primeras fotos
  // en su lugar, para que nada aparezca a medias; si alguien empieza a caminar antes, se prende ya.
  let armada = false;
  const prender = () => hall.classList.add('is-lista');
  const armar = () => {
    if (armada) return;
    armada = true;
    const cerca = marcos.slice(Math.max(0, actual - 1), actual + 3).map((el) => el.querySelector('img')!.decode().catch(() => {}));
    Promise.race([Promise.all([document.fonts?.ready, ...cerca]), new Promise((r) => setTimeout(r, PACIENCIA))])
      .then(() => requestAnimationFrame(prender));
  };
  const acoplar = () => {
    const lugar = listo ? destino() : null;
    pendiente = null;
    listo = medir();
    if (!listo) { document.body.classList.remove('en-sala'); dentro = false; alMover(0, 0, 1); return; }
    // al girar el dispositivo sigues frente a la misma pieza
    rec.saltar(lugar ?? window.scrollY / tramo);
    deLaCruz.soltar();
    pulsadas.clear();
    ponerPagina(rec.s);
    reposo = anunciado = Math.round(rec.s);
    marcos[actual - 1]?.classList.remove('is-current');
    actual = centro = -99;
    opacidad.length = 0;
    pintar();
    armar();
  };
  let antesDe = '';
  const ro = new ResizeObserver(() => {
    const ahora = [view.clientWidth, front.clientHeight, cabecera?.offsetHeight].join();
    if (ahora === antesDe) return;
    antesDe = ahora;
    acoplar();
  });
  ro.observe(view);
  ro.observe(front);
  if (cabecera) ro.observe(cabecera);
  oir('cueva:music-play', () => window.setTimeout(acoplar, 150)); // el reproductor ocupa parte de abajo
  document.fonts?.ready.then(() => { if (listo && !ctl.signal.aborted) acoplar(); });

  return () => {
    ctl.abort();
    ro.disconnect();
    cancelAnimationFrame(raf);
    clearTimeout(espera);
    paredes.soltar();
    document.body.classList.remove('en-sala');
  };
}
