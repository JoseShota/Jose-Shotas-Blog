import sharp from 'sharp';

/**
 * Color dominante de una imagen (0 a 1 por canal). Los pixeles con más color
 * pesan más, para que no todo salga gris. El Museo lo usa para teñir la pared.
 * @param {Buffer | ArrayBuffer} imagen
 * @returns {Promise<[number, number, number]>}
 */
export async function colorDominante(imagen) {
  const data = await sharp(Buffer.from(imagen)).resize(16, 16, { fit: 'fill' }).toColourspace('srgb').removeAlpha().raw().toBuffer();
  const suma = [0, 0, 0];
  let peso = 0;
  for (let i = 0; i < data.length; i += 3) {
    const rgb = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
    const p = 0.08 + Math.max(...rgb) - Math.min(...rgb);
    rgb.forEach((c, k) => { suma[k] += c * p; });
    peso += p;
  }
  return /** @type {[number, number, number]} */ (suma.map((x) => Math.round((x / peso) * 1000) / 1000));
}
