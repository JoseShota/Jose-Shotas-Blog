// Dibuja la sala del Museo con WebGL: paredes, piso con cuadrícula, techo,
// lámparas y el reflejo de los videos en el piso. Cada pixel calcula qué parte
// del pasillo ve, así que cuesta lo mismo con 7 piezas que con 500.
// Las piezas (marco, cédula) no se dibujan aquí: son HTML encima.

export type Medidas = {
  mitad: number; piso: number; techo: number; inicio: number; fin: number; // la caja del pasillo
  primera: number; paso: number; piezas: number; // dónde cuelga cada pieza
  marcos: [Marco, Marco]; // video y foto
};
/** El marco dentro de la pieza, y la separación entre sus dos lámparas. */
export type Marco = { dx: number; y: number; w: number; h: number; lampara: number };
export type Camara = { x: number; y: number; d: number; yaw: number };
export type Vista = { w: number; h: number; cx: number; cy: number; foco: number };
const MAX_COLORES = 32; // las que alcanzan a verse, y de sobra

const VERT = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uCentro; uniform float uAlto, uEscala, uFoco;
uniform vec4 uCam;     // x, y, d, yaw
uniform vec4 uCaja;    // mitad, piso, techo, fin
uniform float uInicio;
uniform vec3 uPiezas;  // primera, paso, cuántas
uniform vec4 uMarco[2]; // video y foto: dx, y, medio ancho, medio alto
uniform vec2 uLampara; // video y foto: separación de lámparas
uniform vec4 uColor[${MAX_COLORES}]; // color, y 0 = video, 1 = foto
out vec4 salida;

const vec3 TEAL = vec3(0.137, 0.565, 0.620);
const vec3 LUZ = vec3(0.94, 0.985, 1.0);

float caja(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
float raya(float x, float grosor, float px) { return smoothstep(grosor + px, grosor, abs(x)) * min(1.0, 2.0 * grosor / px + 0.25); }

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

vec4 de(float i) { return uColor[int(i) % ${MAX_COLORES}]; }

vec3 pared(vec3 p, float lado) {
  float i = pieza(lado, p.z);
  vec3 c = vec3(0.080);
  // un poco más clara arriba del zócalo, para que no se sienta plana
  c *= 1.0 + 0.25 * smoothstep(uCaja.y, uCaja.z, p.y);
  if (i >= 0.0) {
    vec4 col = de(i);
    vec4 marco = uMarco[int(col.a)];
    float d0 = uPiezas.x + i * uPiezas.y, sep = uLampara[int(col.a)];
    c += 0.185 * (foco(p, lado, d0 + sep) + foco(p, lado, d0 - sep)) * LUZ;
    vec2 q = vec2(p.z - d0 - lado * marco.x, p.y - marco.y);
    // sombra del marco sobre la pared
    c *= mix(0.32, 1.0, smoothstep(-20.0, 62.0, caja(q - vec2(0.0, 26.0), marco.zw)));
    // la pantalla tiñe la pared a su alrededor
    float m = caja(q, marco.zw);
    c = m < 0.0 ? col.rgb * 0.85 : c + col.rgb * 0.20 * exp(-m / 95.0);
  }
  return c;
}

// Lo que el piso refleja: la pared sin detalle, solo el color de cada pieza y su luz
vec3 reflejo(vec3 p, float lado, float borroso) {
  float i = pieza(lado, p.z);
  if (i < 0.0) return vec3(0.09);
  vec4 col = de(i);
  vec4 marco = uMarco[int(col.a)];
  float d = p.z - uPiezas.x - i * uPiezas.y;
  vec3 c = vec3(0.09) + 0.10 * LUZ * exp(-d * d / 160000.0);
  return mix(c, col.rgb * 0.85, smoothstep(borroso, -borroso, caja(vec2(d - lado * marco.x, p.y - marco.y), marco.zw)));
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
      c += (0.050 * LUZ + de(i).rgb * 0.05) * exp(-dot(q, q) * 1.6);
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
    c += vec3(0.54) * linea * 0.30;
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
      float z = abs(p.z - uPiezas.x - i * uPiezas.y) - uLampara[int(de(i).a)];
      float r2 = riel * riel + z * z;
      c += LUZ * (0.85 * smoothstep(20.0 + fw.x, 14.0, sqrt(r2)) + 0.20 * exp(-r2 / 5200.0));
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
  const colores = new Float32Array(MAX_COLORES * 4);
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
    for (const n of ['uCentro', 'uAlto', 'uEscala', 'uFoco', 'uCam', 'uCaja', 'uInicio', 'uPiezas', 'uMarco', 'uLampara', 'uColor']) {
      u[n] = gl.getUniformLocation(prog, n);
    }
    gl.uniform4fv(u.uColor, colores);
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
    gl.uniform4fv(u.uMarco, m.marcos.flatMap((x) => [x.dx, x.y, x.w / 2, x.h / 2]));
    gl.uniform2f(u.uLampara, m.marcos[0].lampara, m.marcos[1].lampara);
    if (camara) dibujar(camara); // cambiar de tamaño borra el lienzo
  };
  const dibujar = (cam: Camara) => {
    camara = cam;
    gl.uniform4f(u.uCam, cam.x, cam.y, cam.d, cam.yaw);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  if (!preparar()) return null;

  const perdido = (e: Event) => e.preventDefault();
  canvas.addEventListener('webglcontextlost', perdido);
  canvas.addEventListener('webglcontextrestored', preparar);

  return {
    ajustar,
    dibujar,
    /** El color de las piezas cercanas, para su halo y su reflejo. Cada una ocupa siempre el mismo lugar (su número módulo MAX_COLORES). */
    colorear(desde: number, lista: { color: [number, number, number]; foto: boolean }[]) {
      lista.forEach(({ color, foto }, j) => {
        if (desde + j >= 0) colores.set([...color, foto ? 1 : 0], ((desde + j) % MAX_COLORES) * 4);
      });
      gl.uniform4fv(u.uColor, colores);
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
