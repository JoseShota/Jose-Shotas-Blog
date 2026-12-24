// Une la sala: mide la pantalla, cuelga las piezas y conecta la página,
// los botones, el teclado, el dedo y el mouse con el recorrido.
import { crearParedes, type Vista } from './paredes';
import { crearRecorrido, type Plano } from './recorrido';
import type { Color, Pieza, Sala } from './pieza';

const PANTALLA_APAGADA: Color = [0.12, 0.3, 0.33];

export function iniciarSala(hall: HTMLElement): () => void {
  const $ = <T extends Element = HTMLElement>(s: string) => hall.querySelector<T>(s)!;
  const t = JSON.parse(hall.dataset.textos!) as Record<string, string>;
  const museo = hall.closest<HTMLElement>('[data-museo]')!;

  // Cada sala (videos, Instagram) es una lista de piezas que se cuelga en el mismo pasillo
  const salas = [...hall.querySelectorAll<HTMLElement>('[data-sala]')].map((lista) => ({
    nombre: lista.dataset.sala as Sala,
    lista,
    piezas: JSON.parse(lista.dataset.piezas!) as Pieza[],
    colores: (JSON.parse(lista.dataset.colores!) as (Color | null)[]).map((c) => c ?? PANTALLA_APAGADA),
    marcos: [...lista.querySelectorAll<HTMLElement>('[data-piece]')],
  }));
  let sala = salas[0], { piezas, marcos } = sala;

  const paredes = crearParedes($<HTMLCanvasElement>('.hall-room'));
  if (!paredes) {
    // sin WebGL no hay sala: se queda el mazo
    museo.dataset.vista = 'mazo';
    museo.dataset.sinSala = '';
    return () => {};
  }

  const view = $('.hall-view'), scene = $('.hall-scene'), front = $('.hall-front'), track = $('.hall-track');
  const intro = $('.hall-intro'), fin = $('.end-marker'), pos = $('.hud-pos'), aviso = $('[data-aviso]');
  const barra = $<HTMLInputElement>('.hud-bar input'), principal = $<HTMLButtonElement>('[data-principal]');
  const antes = $<HTMLButtonElement>('[data-step="-1"]'), despues = $<HTMLButtonElement>('[data-step="1"]');
  const cabecera = document.querySelector<HTMLElement>('.site-header');
  const vistas = museo.querySelector<HTMLElement>('.vistas');

  const calma = matchMedia('(prefers-reduced-motion: reduce)');
  const alta = matchMedia('(max-aspect-ratio: 17/20)');
  const conMouse = matchMedia('(hover: hover) and (pointer: fine)');
  const rec = crearRecorrido(() => calma.matches);
  const ctl = new AbortController();
  const oir = <K extends keyof WindowEventMap>(ev: K | string, f: (e: any) => void, op: AddEventListenerOptions = {}) =>
    window.addEventListener(ev as string, f, { ...op, signal: ctl.signal });

  // ---------------------------------------------------------------- Medidas
  let plano: Plano, vista: Vista, k = 1, tramo = 500, listo = false;
  let escala = Math.min(window.devicePixelRatio || 1, conMouse.matches ? 2 : 1.75);
  const dos = (n: number) => String(n).padStart(2, '0');

  const medir = () => {
    const vw = view.clientWidth, vh = view.clientHeight, visible = front.clientHeight;
    if (!vw || !visible) return false; // oculta: se está viendo el mazo
    const fotos = sala.nombre === 'instagram';
    const esAlta = alta.matches, bajita = visible < (esAlta ? 600 : 480);
    const musica = document.querySelector('.gp') ? 60 : 0;
    const arriba = esAlta ? (bajita ? 12 : 28) : bajita ? 16 : 60;
    const abajo = (esAlta ? (bajita ? 136 : 150) : bajita ? 76 : 92) + musica;
    const libre = Math.max(180, visible - arriba - abajo);
    const cy = arriba + libre / 2;

    let mitad: number, piso: number, techo: number, marco: Plano['marco'];
    if (esAlta) {
      const [w, h] = fotos ? [560, 700] : [640, 360];
      k = Math.min((vw * 0.87) / w, libre / (fotos ? 1040 : bajita ? 740 : 700), 2);
      const alto = libre / k;
      mitad = 450;
      piso = Math.min(640, Math.max(480, alto / 2 + 40));
      techo = -piso;
      marco = { dx: 0, y: -Math.min(alto / 2 - h / 2 - (bajita ? 12 : fotos ? 40 : 32), 280), w, h };
    } else {
      const [w, h, total] = fotos ? [440, 550, 880] : [620, 349, 1060];
      k = Math.min(Math.min(vw * 0.8, vw - 200) / total, libre / (fotos ? 600 : 430), 2);
      mitad = 650; piso = 340; techo = -430;
      marco = { dx: (total - w) / 2, y: 0, w, h };
    }
    const paso = esAlta ? 1000 : 950, primera = esAlta ? 1250 : 1400;
    plano = {
      mitad, piso, techo, marco, paso, primera, inicio: -700,
      piezas: marcos.length, fin: primera + (marcos.length - 1) * paso + 1700,
      lampara: esAlta ? 150 : fotos ? 200 : 265, distancia: esAlta ? 800 : 1050, giro: esAlta ? 80 : 75,
    };
    vista = { w: vw, h: vh, cx: vw / 2, cy, foco: plano.distancia * k };

    hall.style.setProperty('--k', String(k));
    hall.style.setProperty('--tramos', String(marcos.length + 1));
    museo.style.setProperty('--cabecera', `${cabecera?.offsetHeight ?? 0}px`);
    hall.style.setProperty('--letrero', `${(cabecera?.offsetHeight ?? 0) + (vistas?.offsetHeight ?? 0)}px`);
    view.style.perspective = `${vista.foco}px`;
    view.style.perspectiveOrigin = `50% ${cy}px`;
    scene.style.top = `${cy}px`;

    const px = (n: number) => `${n * k}px`;
    marcos.forEach((el, i) => {
      const lado = i % 2 === 0 ? 1 : -1;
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
    });
    fin.style.transform = `translate3d(0, 0, ${px(-plano.fin + 4)}) translate(-50%, -50%)`;

    rec.usar(plano);
    tramo = Math.round(Math.min(visible, 900) * 0.62);
    track.style.height = `calc(${rec.ultima * tramo}px + 100vh)`;
    track.style.height = `calc(${rec.ultima * tramo}px + 100lvh)`;
    return true;
  };

  // ---------------------------------------------------------------- Cuadro por cuadro
  let raf = 0, ultimo = 0, actual = -1, lentos = 0, dentro = false;
  const opacidad: number[] = [];

  const pintar = () => {
    const c = rec.camara(), s = rec.s;
    paredes.dibujar(plano, c, vista, escala, 1 - 0.7 * rec.cerca);
    scene.style.transform = `translateZ(${vista.foco}px) rotateY(${c.yaw}rad) translate3d(${-c.x * k}px, ${-c.y * k}px, ${c.d * k}px)`;

    const co = Math.cos(c.yaw), se = Math.sin(c.yaw), ancho = marcos[0].offsetWidth / k / 2;
    marcos.forEach((el, i) => {
      const x = (i % 2 === 0 ? 1 : -1) * plano.mitad - c.x, d = plano.primera + i * plano.paso - c.d;
      const z = x * se + d * co, borde = z + ancho * Math.abs(co);
      // detrás de la cámara se apagan sin salir del orden de lectura; a lo lejos se pierden en la penumbra
      const o = borde < 40 ? 0 : Math.round(100 * Math.exp(-Math.max(0, z - 1150) / 2700)) / 100;
      if (opacidad[i] === o) return;
      opacidad[i] = o;
      el.style.opacity = String(o);
      el.style.pointerEvents = o ? '' : 'none';
    });
    intro.style.opacity = String(Math.max(0, 1 - s * 6));
    if (dentro !== s > 0.12) {
      dentro = s > 0.12;
      hall.classList.toggle('is-inside', dentro);
      document.body.classList.toggle('en-sala', dentro);
    }
    hall.classList.toggle('is-near', rec.cerca > 0.15);
    hall.style.setProperty('--avance', (s / rec.ultima).toFixed(4));

    const cerca = Math.round(s);
    if (cerca !== actual) llegar(cerca);
  };

  const otraSala = () => salas.find((x) => x !== sala);

  /** La parada más cercana cambió: actualiza botones, barra y lo que se carga. */
  const llegar = (n: number) => {
    actual = n;
    const pieza = piezas[n - 1];
    marcos.forEach((el, i) => el.classList.toggle('is-current', i === n - 1));
    hall.classList.toggle('is-entry', n === 0);
    hall.classList.toggle('is-end', n === rec.ultima);
    pos.textContent = pieza ? `${dos(n)} / ${dos(piezas.length)}` : n === 0 ? t.entrance : t.exit;
    principal.textContent = pieza ? (pieza.tipo === 'video' ? `▶ ${t.watch}` : t.post) : n === 0 ? t.enter : otraSala() ? `${t[`ir_${otraSala()!.nombre}`]} →` : `↑ ${t.restart}`;
    pieza ? principal.setAttribute('aria-label', `${pieza.tipo === 'video' ? t.watch : t.post}: ${pieza.titulo}`) : principal.removeAttribute('aria-label');
    // en la entrada y al final sobra una flecha: se retira y el foco pasa al botón principal
    for (const [b, fuera] of [[antes, n === 0], [despues, n === 0 || n === rec.ultima]] as const) {
      if (fuera && document.activeElement === b) principal.focus({ preventScroll: true });
      b.classList.toggle('is-off', fuera);
    }
    if (document.activeElement !== barra) barra.value = String(n);
    barra.setAttribute('aria-valuetext', descripcion(n));
    for (const i of [n - 1, n]) if (marcos[i]) nitidez(i);
  };
  const descripcion = (n: number) => {
    const p = piezas[n - 1];
    return p ? `${t.piece} ${n} ${t.of} ${piezas.length}: ${p.titulo}` : n === 0 ? t.entrance : t.exit;
  };

  // La miniatura chica carga al instante; la de alta resolución la reemplaza al acercarse.
  const mejoradas = new Set<Pieza>();
  const nitidez = (i: number) => {
    const pieza = piezas[i], img = marcos[i]?.querySelector('img');
    if (!img || pieza?.tipo !== 'video' || mejoradas.has(pieza)) return;
    mejoradas.add(pieza);
    const hd = new Image();
    hd.onload = () => { if (hd.naturalWidth > 640) img.src = hd.src; }; // YouTube responde 120 px cuando no existe
    hd.src = `https://i.ytimg.com/vi/${pieza.id}/maxresdefault.jpg`;
  };

  const cuadro = (ahora: number) => {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0.001, (ahora - ultimo) / 1000));
    // si el equipo no alcanza, baja la resolución de las paredes antes que la fluidez
    if (ultimo && ahora - ultimo < 200) {
      lentos = ahora - ultimo > 22 ? lentos + 1 : Math.max(0, lentos - 0.5);
      if (lentos > 10 && escala > 0.75) { escala = Math.max(0.75, escala * 0.75); lentos = 0; }
    }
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
  let reposo = 0, dedo = false, espera = 0, anunciado = 0;

  const ir = (a: number) => {
    const destino = Math.min(rec.ultima, Math.max(0, a));
    clearTimeout(espera);
    rec.ir(destino);
    reposo = destino;
    // la página se pone de una vez en el lugar final; la cámara hace el camino
    window.scrollTo({ top: destino * tramo, behavior: 'instant' });
    despertar();
  };
  const paso = (dir: number) => ir(rec.destino + dir);

  // Al terminar de moverse: avisa al lector de pantalla
  const reposar = () => {
    const n = Math.round(rec.s);
    if (n !== anunciado) { anunciado = n; aviso.textContent = descripcion(n); }
  };

  // Al soltar la página entre dos piezas, la cámara termina el paso en la dirección que llevaba
  const acomodar = () => {
    if (dedo || rec.viajando || calma.matches || !listo) return;
    const s = window.scrollY / tramo, avance = s - reposo;
    if (Math.abs(s - Math.round(s)) < 0.015) { reposo = Math.round(s); return; }
    ir(Math.abs(avance) < 0.1 ? reposo : avance > 0 ? Math.ceil(s - 0.1) : Math.floor(s + 0.1));
  };
  const alDeslizar = () => {
    if (!listo) return;
    const s = window.scrollY / tramo;
    if (rec.viajando && Math.abs(s - rec.destino) < 0.01) return; // es nuestro propio salto
    rec.seguir(s);
    clearTimeout(espera);
    espera = window.setTimeout(acomodar, 130);
    despertar();
  };
  oir('scroll', alDeslizar, { passive: true });

  // ---------------------------------------------------------------- Botones y piezas
  const abrir = (i: number, reproducir: boolean) => {
    const lanzar = () => window.dispatchEvent(new CustomEvent('museo:abrir', { detail: { pieza: piezas[i], reproducir } }));
    if (calma.matches || Math.abs(rec.s - (i + 1)) > 0.2) return lanzar();
    rec.acercar(true);
    despertar();
    window.setTimeout(lanzar, 380);
  };
  oir('museo:cerrado', () => { rec.acercar(false); despertar(); });

  hall.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    const boton = el.closest<HTMLElement>('[data-step], [data-ir], [data-principal], [data-open]');
    if (!boton) return;
    if (boton.dataset.step) return paso(Number(boton.dataset.step));
    if (boton.dataset.ir) { ir(Number(boton.dataset.ir)); principal.focus({ preventScroll: true }); return; }
    if (boton === principal) {
      const n = rec.destino;
      if (n === 0) return ir(1);
      if (n < rec.ultima) return abrir(n - 1, true);
      const otra = otraSala();
      return otra ? void window.dispatchEvent(new CustomEvent('museo:pedir', { detail: otra.nombre })) : ir(0);
    }
    const i = Number(boton.dataset.open);
    // de lejos, el clic te lleva a la pieza; de frente (o con teclado), la abre
    if (e.detail > 0 && rec.destino !== i + 1) return ir(i + 1);
    abrir(i, !('leer' in boton.dataset));
  }, { signal: ctl.signal });

  hall.addEventListener('focusin', (e) => {
    const boton = (e.target as HTMLElement).closest<HTMLElement>('[data-open]');
    if (boton?.matches(':focus-visible') && rec.destino !== Number(boton.dataset.open) + 1) ir(Number(boton.dataset.open) + 1);
  }, { signal: ctl.signal });
  barra.addEventListener('input', () => ir(Number(barra.value)), { signal: ctl.signal });

  // ---------------------------------------------------------------- Teclado
  oir('keydown', (e: KeyboardEvent) => {
    if (!listo || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
    const en = e.target as HTMLElement;
    if (en.closest?.('input, textarea, select, dialog, .gp, details[open]')) return;
    const dir: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 };
    let a: number | null = e.key in dir ? rec.destino + dir[e.key] : e.key === 'Home' ? 0 : e.key === 'End' ? rec.ultima : null;
    if (e.key === ' ' && !en.closest?.('button, a, summary')) a = rec.destino + (e.shiftKey ? -1 : 1);
    if (a === null) return;
    e.preventDefault();
    if (e.repeat && rec.viajando) return; // con la tecla apretada, camina pieza por pieza
    ir(a);
  });

  // ---------------------------------------------------------------- Dedo: deslizar a los lados también camina
  let x0 = 0, y0 = 0;
  hall.addEventListener('touchstart', (e) => {
    dedo = true;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
  }, { passive: true, signal: ctl.signal });
  for (const ev of ['touchend', 'touchcancel'] as const) {
    oir(ev, (e: TouchEvent) => {
      if (!dedo) return;
      dedo = e.touches.length > 0;
      const c = e.changedTouches[0], dx = c.clientX - x0, dy = c.clientY - y0;
      if (ev === 'touchend' && e.target !== barra && Math.abs(dx) > 45 && Math.abs(dx) > 1.6 * Math.abs(dy)) return paso(dx < 0 ? 1 : -1);
      clearTimeout(espera);
      espera = window.setTimeout(acomodar, 130);
    }, { passive: true });
  }

  // ---------------------------------------------------------------- Laptop: dos dedos a los lados, y mirar con el mouse
  let empuje = 0, candado = false, suelta = 0;
  hall.addEventListener('wheel', (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault(); // si no, el navegador regresa de página
    clearTimeout(suelta);
    suelta = window.setTimeout(() => { empuje = 0; candado = false; }, 110);
    empuje += e.deltaX;
    if (!candado && Math.abs(empuje) > 40) { candado = true; paso(empuje > 0 ? 1 : -1); }
  }, { passive: false, signal: ctl.signal });

  if (conMouse.matches) {
    oir('pointermove', (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !listo || calma.matches) return;
      rec.mirar((e.clientX / vista.w - 0.5) * 2, (e.clientY / front.clientHeight - 0.5) * 2);
      despertar();
    }, { passive: true });
    document.documentElement.addEventListener('mouseleave', () => { rec.mirar(0, 0); despertar(); }, { signal: ctl.signal });
  }

  // ---------------------------------------------------------------- Cambiar de sala
  const colgar = (nombre?: string) => {
    sala = salas.find((x) => x.nombre === nombre) ?? salas[0];
    ({ piezas, marcos } = sala);
    for (const x of salas) x.lista.hidden = x !== sala;
    for (const el of hall.querySelectorAll<HTMLElement>('[data-letrero]')) el.hidden = el.dataset.letrero !== sala.nombre;
    hall.dataset.forma = sala.nombre;
    paredes.colorear(sala.colores);
    barra.max = String(piezas.length + 1);
  };
  oir('museo:coleccion', (e: CustomEvent<string>) => {
    if (e.detail === sala.nombre) return;
    const cambiar = () => {
      colgar(e.detail);
      window.scrollTo({ top: 0, behavior: 'instant' });
      listo = false; // empieza en la entrada
      acoplar();
      aviso.textContent = hall.querySelector(`[data-letrero="${sala.nombre}"]`)?.textContent?.trim() ?? '';
      view.classList.remove('is-dark');
    };
    if (calma.matches || !listo) return cambiar();
    view.classList.add('is-dark'); // se apaga la luz, se cuelgan las piezas y se vuelve a encender
    window.setTimeout(cambiar, 320);
  });

  // ---------------------------------------------------------------- Arranque y cambios de tamaño
  colgar(museo.dataset.coleccion);
  const acoplar = () => {
    const lugar = listo ? rec.destino : null;
    listo = medir();
    if (!listo) { document.body.classList.remove('en-sala'); dentro = false; return; }
    // al girar el dispositivo sigues frente a la misma pieza
    if (lugar !== null && Math.abs(window.scrollY - lugar * tramo) > 1) window.scrollTo({ top: lugar * tramo, behavior: 'instant' });
    rec.saltar(lugar ?? window.scrollY / tramo);
    reposo = anunciado = Math.round(rec.s);
    actual = -1;
    opacidad.length = 0;
    pintar();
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
