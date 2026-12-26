import { colorDominante } from './color.mjs';

/** Acepta un ID o cualquier enlace de YouTube y devuelve el ID de 11 caracteres */
export function youtubeId(input: string = ''): string | null {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([\w-]{11})/);
  return m ? m[1] : null;
}

const colores = new Map<string, Promise<[number, number, number] | null>>();
/**
 * Color dominante de la miniatura (0 a 1 por canal), calculado al construir el sitio.
 * Si YouTube no responde devuelve null y la sala usa su propio tono.
 */
export function colorDeMiniatura(id: string) {
  if (!colores.has(id)) colores.set(id, (async () => {
    try {
      const r = await fetch(`https://i.ytimg.com/vi/${id}/mqdefault.jpg`, { signal: AbortSignal.timeout(5000) });
      if (!r.ok) return null;
      return await colorDominante(await r.arrayBuffer());
    } catch { return null; }
  })());
  return colores.get(id)!;
}
