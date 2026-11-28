// Calificación de películas y libros: de 1 a 5, con un decimal como máximo (p. ej. 4.3).
export const RATING_MIN = 1;
export const RATING_MAX = 5;

/** Redondea a un decimal. */
export const roundRating = (n: number) => Math.round(n * 10) / 10;

/** Posición (0–100 %) del valor sobre la recta 1–5. */
export const ratingPosition = (n: number) =>
  ((Math.min(RATING_MAX, Math.max(RATING_MIN, n)) - RATING_MIN) / (RATING_MAX - RATING_MIN)) * 100;

/** Siempre con un decimal: 4 → "4.0", 4.25 → "4.3". */
export const formatRating = (n: number) => roundRating(n).toFixed(1);

/** Promedio de las calificaciones que existen (ignora las vacías). */
export function averageRating(values: Array<number | null | undefined>) {
  const rated = values.filter((v): v is number => typeof v === 'number');
  return rated.length ? roundRating(rated.reduce((s, v) => s + v, 0) / rated.length) : null;
}
