// Los países se escriben en el editor en cualquier idioma; aquí salen en el de la página.
import type { Lang } from './i18n';

const nombres = {
  es: new Intl.DisplayNames('es', { type: 'region', fallback: 'none' }),
  en: new Intl.DisplayNames('en', { type: 'region', fallback: 'none' }),
};

// nombre en español o en inglés -> código del país
const codigos = new Map<string, string>();
const letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
for (const a of letras) {
  for (const b of letras) {
    for (const lista of [nombres.es, nombres.en]) {
      const nombre = lista.of(a + b)?.toLowerCase();
      if (nombre && !codigos.has(nombre)) codigos.set(nombre, a + b);
    }
  }
}

/** "South Korea; Japan" -> "Corea del Sur, Japón". Lo que no reconoce lo deja como está. */
export function paisesEn(texto: string, lang: Lang) {
  // primero entero: hay países con "and" o "y" en el nombre
  const uno = (nombre: string) => {
    const codigo = codigos.get(nombre.toLowerCase());
    return codigo && nombres[lang].of(codigo);
  };
  const partes = texto.split(/\s*[;,/]\s*/).filter(Boolean).flatMap((parte) =>
    uno(parte) ? [parte] : parte.split(/\s+(?:and|y|e)\s+/i));
  return partes.map((p) => uno(p) ?? p).join(', ');
}
