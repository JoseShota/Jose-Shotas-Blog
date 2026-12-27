// Dibuja la sala del Museo con WebGL: paredes, piso con cuadrícula, techo,
// lámparas y el reflejo de los videos en el piso. Cada pixel calcula qué parte
// del pasillo ve, así que cuesta lo mismo con 7 piezas que con 500.
// Las piezas (marco, cédula) no se dibujan aquí: son HTML encima.

export type Medidas = {
  mitad: number; piso: number; techo: number; inicio: number; fin: number; // la caja del pasillo
  primera: number; paso: number; piezas: number; // dónde cuelga cada pieza
  dx: number; // del centro de la pieza al de su marco
};
/** El marco de una pieza: su altura en la pared, su tamaño y la separación entre sus dos lámparas. */
export type Marco = { y: number; w: number; h: number; lampara: number };
/** luz: el centro del tramo con la luz despierta; va un poco adelante del visitante. */
export type Camara = { x: number; y: number; d: number; yaw: number; luz: number };
export type Vista = { w: number; h: number; cx: number; cy: number; foco: number };

// El pasillo está en penumbra y las lámparas despiertan al acercarse el visitante. La luz
// depende solo de la distancia, en piezas: plena hasta PLENA y dormida desde DORMIDA. El tramo va
// adelantado (ADELANTE), para que cada lámpara despierte cuando ya la ves venir y no cuando la pasaste.
export const ADELANTE = 0.55;
const PLENA = 1.05, DORMIDA = 1.95;
/** Qué tan despierta está la luz (0 a 1) en el punto d del pasillo. Es la misma cuenta que hace el shader. */
export function despierta(d: number, cam: Camara, paso: number) {
  const x = Math.min(1, Math.max(0, (Math.abs(d - cam.luz) / paso - PLENA) / (DORMIDA - PLENA)));
  return 1 - x * x * (3 - 2 * x);
}

const CUPO = 32; // piezas que las paredes conocen a la vez: las que alcanzan a verse, y de sobra

const VERT = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uCentro; uniform float uAlto, uEscala, uFoco;
uniform vec4 uCam;     // x, y, d, yaw
uniform vec4 uCaja;    // mitad, piso, techo, fin
uniform float uInicio, uLuz;
uniform vec3 uPiezas;  // primera, paso, cuántas
uniform float uDx;     // del centro de la pieza al de su marco
uniform vec4 uMarco[${CUPO}]; // y, medio ancho, medio alto, separación de lámparas
uniform vec3 uColor[${CUPO}];
out vec4 salida;

const vec3 TEAL = vec3(0.137, 0.565, 0.620);
const vec3 LUZ = vec3(0.94, 0.985, 1.0);

float caja(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
float raya(float x, float grosor, float px) { return smoothstep(grosor + px, grosor, abs(x)) * min(1.0, 2.0 * grosor / px + 0.25); }

// Qué tan despierta está la luz en ese punto del pasillo
float despierta(float d) { return 1.0 - smoothstep(${PLENA.toFixed(2)}, ${DORMIDA.toFixed(2)}, abs(d - uLuz) / uPiezas.y); }

// La pieza más cercana sobre esa pared (las pares van a la derecha)
float pieza(float lado, float d) {
  float o = lado > 0.0 ? 0.0 : 1.0;
  float i = 2.0 * round((d - uPiezas.x - o * uPiezas.y) / (2.0 * uPiezas.y)) + o;
  return i < 0.0 || i >= uPiezas.z ? -1.0 : i;
}

// Foco de techo: ilumina la pared en forma de arco, como en una galería
float foco(vec3 p, float lado, float d) {
  vec3 l = vec3(lado * (uCaja.x - 250.0), uCaja.z + 26.0, d);
  vec3 v = p - l;
  vec3 mira = normalize(vec3(lado * 250.0, -uCaja.z * 0.98, 0.0));
  float r = length(v);
  float cono = smoothstep(0.74, 0.985, dot(v / r, mira));
  return cono * 0.62 * (122500.0 + uCaja.z * uCaja.z) / (r * r + 60000.0);
}

int de(float i) { return int(i) % ${CUPO}; }

vec3 pared(vec3 p, float lado) {
  float i = pieza(lado, p.z);
  vec3 c = vec3(mix(0.036, 0.080, despierta(p.z)));
  // un poco más clara arriba del zócalo, para que no se sienta plana
  c *= 1.0 + 0.25 * smoothstep(uCaja.y, uCaja.z, p.y);
  if (i >= 0.0) {
    vec3 col = uColor[de(i)];
    vec4 marco = uMarco[de(i)];
    float d0 = uPiezas.x + i * uPiezas.y, luz = despierta(d0);
    c += 0.24 * luz * (foco(p, lado, d0 + marco.w) + foco(p, lado, d0 - marco.w)) * LUZ;
    vec2 q = vec2(p.z - d0 - lado * uDx, p.y - marco.x);
    // sombra del marco sobre la pared
    c *= mix(0.32, 1.0, smoothstep(-20.0, 62.0, caja(q - vec2(0.0, 26.0), marco.yz)));
    // la pantalla tiñe la pared a su alrededor
    float m = caja(q, marco.yz);
    c = m < 0.0 ? col * 0.85 * luz : c + col * 0.20 * luz * exp(-m / 95.0);
  }
  return c;
}

// Lo que el piso refleja: la pared sin detalle, solo el color de cada pieza y su luz
vec3 reflejo(vec3 p, float lado, float borroso) {
  float i = pieza(lado, p.z);
  vec3 c = vec3(mix(0.04, 0.09, despierta(p.z)));
  if (i < 0.0) return c;
  vec4 marco = uMarco[de(i)];
  float d = p.z - uPiezas.x - i * uPiezas.y, luz = despierta(p.z - d);
  c += 0.10 * luz * LUZ * exp(-d * d / 160000.0);
  return mix(c, uColor[de(i)] * (0.12 + 0.73 * luz), smoothstep(borroso, -borroso, caja(vec2(d - lado * uDx, p.y - marco.x), marco.yz)));
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uAlto - gl_FragCoord.y) / uEscala;
  vec3 r = vec3((px - uCentro) / uFoco, 1.0);
  float co = cos(uCam.w), se = sin(uCam.w);
  vec3 dir = vec3(r.x * co + se, r.y, -r.x * se + co);
  vec3 ojo = uCam.xyz;

  float tx = ((dir.x > 0.0 ? uCaja.x : -uCaja.x) - ojo.x) / (abs(dir.x) < 1e-5 ? 1e-5 : dir.x);
  float ty = ((dir.y > 0.0 ? uCaja.y : uCaja.z) - ojo.y) / (abs(dir.y) < 1e-5 ? 1e-5 : dir.y);
  float td = ((dir.z > 0.0 ? uCaja.w : uInicio) - ojo.z) / (abs(dir.z) < 1e-5 ? 1e-5 : dir.z);
  float t = min(abs(tx), min(abs(ty), abs(td)));
  vec3 p = ojo + dir * t;
  vec2 fw = min(fwidth(p.xz), vec2(90.0));
  float fy = min(fwidth(p.y), 60.0);
  float lejos = t * length(dir);
  vec3 c;

  if (t == abs(ty) && dir.y > 0.0) {
    // piso
    float celda = uCaja.x / 6.0;
    vec2 g = abs(fract(p.xz / celda + 0.5) - 0.5) * celda;
    float linea = max(raya(g.x, 0.7, fw.x * 1.3), raya(g.y, 0.7, fw.y * 1.3));
    c = vec3(0.030);
    float lado = p.x > 0.0 ? 1.0 : -1.0;
    float i = pieza(lado, p.z);
    if (i >= 0.0) {
      vec2 q = vec2((uCaja.x - abs(p.x)) / 330.0, (p.z - uPiezas.x - i * uPiezas.y) / 520.0);
      c += (0.050 * LUZ + uColor[de(i)] * 0.05) * despierta(uPiezas.x + i * uPiezas.y) * exp(-dot(q, q) * 1.6);
    }
    // reflejo pulido de las paredes
    vec3 rd = vec3(dir.x, -dir.y, dir.z);
    float rx = ((rd.x > 0.0 ? uCaja.x : -uCaja.x) - p.x) / (abs(rd.x) < 1e-5 ? 1e-5 : rd.x);
    vec3 q = p + rd * abs(rx);
    if (q.y > uCaja.z && q.z < uCaja.w && q.z > uInicio) {
      float alto = uCaja.y - q.y;
      float roce = pow(1.0 - abs(dir.y) / length(dir), 3.0);
      c += reflejo(q, rd.x > 0.0 ? 1.0 : -1.0, 16.0 + alto * 0.16) * (0.12 + 0.42 * roce) * exp(-alto / 620.0);
    }
    c += vec3(0.54) * linea * mix(0.16, 0.30, despierta(p.z));
    float orilla = uCaja.x - abs(p.x);
    c += TEAL * 0.26 * exp(-orilla / 34.0);
  } else if (t == abs(ty)) {
    // techo, con sus rieles y lámparas
    c = vec3(0.020);
    float lado = p.x > 0.0 ? 1.0 : -1.0;
    float riel = abs(p.x) - (uCaja.x - 250.0);
    c += vec3(0.10) * raya(riel, 5.0, fw.x);
    float i = pieza(lado, p.z);
    if (i >= 0.0) {
      float z = abs(p.z - uPiezas.x - i * uPiezas.y) - uMarco[de(i)].w;
      float r2 = riel * riel + z * z;
      c += mix(0.10, 1.0, despierta(uPiezas.x + i * uPiezas.y)) * LUZ * (0.85 * smoothstep(20.0 + fw.x, 14.0, sqrt(r2)) + 0.20 * exp(-r2 / 5200.0));
    }
    c += TEAL * 0.10 * exp(-(uCaja.x - abs(p.x)) / 22.0);
  } else {
    if (t == abs(tx)) {
      float lado = dir.x > 0.0 ? 1.0 : -1.0;
      c = pared(p, lado);
      // juntas entre tableros
      float j = mod(p.z - uPiezas.x - uPiezas.y * 0.5, uPiezas.y);
      j = min(j, uPiezas.y - j);
      c *= 1.0 - 0.55 * raya(j, 1.6, fw.y);
    } else {
      // pared del fondo, con su propia luz
      vec2 q = p.xy / vec2(uCaja.x * 0.8, uCaja.y * 0.9);
      c = vec3(0.072) + 0.120 * LUZ * exp(-dot(q, q) * 1.5);
      float e = uCaja.x - abs(p.x);
      c *= 0.7 + 0.3 * smoothstep(0.0, 70.0, e);
    }
    // zócalo de luz y cornisa
    float z = uCaja.y - p.y;
    c = mix(c, TEAL * 1.05, raya(z, 3.2, fy));
    c += TEAL * 0.20 * exp(-z / 30.0);
    c += TEAL * 0.22 * raya(p.y - uCaja.z, 2.0, fy);
  }

  c = mix(vec3(0.026, 0.028, 0.030), c, exp(-lejos / 3000.0));
  // grano mínimo: evita las bandas en los degradados oscuros
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  salida = vec4(c + (n - 0.5) / 160.0, 1.0);
}`;

/** Devuelve null si el navegador no tiene WebGL2. */
export function crearParedes(canvas: HTMLCanvasElement) {
  const colores = new Float32Array(CUPO * 3), marcos = new Float32Array(CUPO * 4);
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;

  let u: Record<string, WebGLUniformLocation | null> = {};
  let medidas: [Medidas, Vista, number] | null = null, camara: Camara | null = null;
  const preparar = () => {
    const prog = gl.createProgram()!;
    for (const [tipo, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const s = gl.createShader(tipo)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    gl.bindVertexArray(gl.createVertexArray());
    u = {};
    for (const n of ['uCentro', 'uAlto', 'uEscala', 'uFoco', 'uCam', 'uCaja', 'uInicio', 'uLuz', 'uPiezas', 'uDx', 'uMarco', 'uColor']) {
      u[n] = gl.getUniformLocation(prog, n);
    }
    gl.uniform3fv(u.uColor, colores);
    gl.uniform4fv(u.uMarco, marcos);
    if (medidas) ajustar(...medidas);
    return true;
  };

  /** Medidas de la sala y la pantalla. escala: píxeles dibujados por píxel de página. */
  const ajustar = (m: Medidas, v: Vista, escala: number) => {
    medidas = [m, v, escala];
    const w = Math.round(v.w * escala), h = Math.round(v.h * escala);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(u.uCentro, v.cx, v.cy);
    gl.uniform1f(u.uAlto, h);
    gl.uniform1f(u.uEscala, escala);
    gl.uniform1f(u.uFoco, v.foco);
    gl.uniform4f(u.uCaja, m.mitad, m.piso, m.techo, m.fin);
    gl.uniform1f(u.uInicio, m.inicio);
    gl.uniform3f(u.uPiezas, m.primera, m.paso, m.piezas);
    gl.uniform1f(u.uDx, m.dx);
    if (camara) dibujar(camara); // cambiar de tamaño borra el lienzo
  };
  const dibujar = (cam: Camara) => {
    camara = cam;
    gl.uniform4f(u.uCam, cam.x, cam.y, cam.d, cam.yaw);
    gl.uniform1f(u.uLuz, cam.luz);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  if (!preparar()) return null;

  const perdido = (e: Event) => e.preventDefault();
  canvas.addEventListener('webglcontextlost', perdido);
  canvas.addEventListener('webglcontextrestored', preparar);

  return {
    ajustar,
    dibujar,
    /** El marco y el color de una pieza, para su luz, su halo y su reflejo. Cada una ocupa siempre el mismo lugar (su número módulo CUPO). */
    vestir(i: number, { y, w, h, lampara }: Marco, color: [number, number, number]) {
      colores.set(color, (i % CUPO) * 3);
      marcos.set([y, w / 2, h / 2, lampara], (i % CUPO) * 4);
    },
    /** Manda a la tarjeta de video lo que se vistió. */
    estrenar() {
      gl.uniform3fv(u.uColor, colores);
      gl.uniform4fv(u.uMarco, marcos);
    },
    /** Cuántos milisegundos le cuesta un cuadro a esta tarjeta de video. */
    cronometrar(cam: Camara) {
      const punto = new Uint8Array(4);
      const esperar = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, punto);
      dibujar(cam);
      esperar(); // el primero incluye preparar el programa: no cuenta
      const t = performance.now();
      for (let i = 0; i < 3; i++) dibujar(cam);
      esperar();
      return (performance.now() - t) / 3;
    },
    soltar() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
