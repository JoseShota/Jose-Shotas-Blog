// Versiones ligeras de las portadas de la música. Las originales pesan hasta
// varios megas; estas las hace `npm run portadas` (scripts/portadas.mjs).
// El nombre sale de la dirección de la original, así que no hay lista que mantener.
function clave(ruta) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < ruta.length; i++) {
    const c = ruta.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (b >>> 0).toString(36).padStart(7, '0') + (a >>> 0).toString(36).padStart(7, '0');
}

/** 'chica' para los reproductores; 'grande' para la Curaduría y la pantalla de bloqueo. */
export function portada(url, tamano = 'grande') {
  if (!url) return url;
  const nombre = clave(new URL(url, 'https://www.joseshota.net').pathname);
  return `/portadas/${nombre}${tamano === 'chica' ? '-chica.webp' : '.jpg'}`;
}

/** Si una canción nueva todavía no tiene versión ligera, se usa la original. */
export function usarOriginal(e, original) {
  const img = e.currentTarget;
  if (original && img.dataset.original !== original) {
    img.dataset.original = original;
    img.src = original;
  } else {
    img.style.visibility = 'hidden';
  }
}
