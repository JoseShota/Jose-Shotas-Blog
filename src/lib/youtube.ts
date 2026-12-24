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
      const { default: sharp } = await import('sharp');
      const { data } = await sharp(Buffer.from(await r.arrayBuffer())).resize(16, 9).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      // promedio que pesa más los pixeles con color, para que no todo salga gris
      const suma = [0, 0, 0];
      let peso = 0;
      for (let i = 0; i < data.length; i += 3) {
        const [a, b, c] = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
        const p = 0.08 + Math.max(a, b, c) - Math.min(a, b, c);
        suma[0] += a * p; suma[1] += b * p; suma[2] += c * p;
        peso += p;
      }
      return suma.map((x) => Math.round((x / peso) * 1000) / 1000) as [number, number, number];
    } catch { return null; }
  })());
  return colores.get(id)!;
}
