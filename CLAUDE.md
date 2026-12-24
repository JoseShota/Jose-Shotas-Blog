# joseshota.net: guía para Claude

Sitio personal de Jose Shōta. Está hecho en Astro y Vercel lo publica solo con cada push a `main`. Jose casi siempre trabaja por voz: respuestas cortas, sin rutas de archivos ni código, y una pregunta a la vez.

## Cinemateca (películas)

Cada película es un archivo en `src/content/cine/<slug>.mdoc`. Usa `mujercitas.mdoc` y `duna-parte-tres.mdoc` como modelo. Campos:

- `titulo`: título con el que se estrenó en México. Entre comillas si lleva dos puntos.
- `tituloOriginal`, `anio`, `direccion`, `pais`: verifícalos en la web, no de memoria.
- `vista`: fecha en que la vio (AAAA-MM-DD). El sitio muestra el día exacto. Si solo recuerda una fecha aproximada, usa una estimación y díselo.
- `calificacion`: la que él diga, de 1 a 5, con un decimal como máximo.
- `poster`: opcional. Usa las imágenes que Jose adjunte: guárdalas en `src/assets/cine/<slug>/poster.<ext>` y apunta a `../../assets/cine/<slug>/poster.<ext>`. Sin póster, el sitio muestra la primera letra.
- `frase`: opcional. La línea que sale en las tarjetas para redes, siempre con palabras de la reseña y sin spoilers. Si falta, se usa el inicio de la reseña.
- `idioma: es` y `borrador: false` al publicar. Con `borrador: true` no aparece en el sitio.

## Cómo escribir las reseñas

- En español, en primera persona y con sus palabras. Él las dicta, a veces en inglés; se traducen y se ordenan, no se adornan.
- No agregues opiniones, escenas ni elogios que él no haya dicho.
- El dictado confunde nombres (por ejemplo, "Reagan" era *Ray Gunn*). Verifica títulos, personajes y actores, y dile qué corregiste.
- Si la reseña se queda general, hazle una sola pregunta: qué escena o momento se le quedó.
- Los detalles de la trama van dentro de `{% Spoiler aviso="..." %} ... {% /Spoiler %}`.
- Si cambia de opinión sobre una calificación, actualiza la película que ya existe; no crees otra.

## Versión en inglés

Toda reseña lleva su traducción. El español va en `src/content/cine/<slug>.mdoc` y el inglés en `src/content/cine/<slug>/resenaEn.mdoc` (solo el texto, sin encabezado). En el archivo principal se agregan `tituloEn` y, si hace falta, `fraseEn`. La calificación, la fecha y el póster se comparten.

- Traduce con su voz: natural, sin adornar ni agregar nada. Si él dictó en inglés, usa sus propias palabras.
- Usa los títulos oficiales en inglés, también dentro del texto.
- Si cambia una versión, actualiza la otra. Los spoilers van marcados en las dos.

## Tarjetas para compartir

Cada reseña genera sola tres imágenes al construir el sitio: historia, publicación y vista previa del enlace. La plantilla está en `src/lib/tarjeta.ts` y los botones en `src/components/Compartir.astro`. No hay que subir nada a mano; si cambias la plantilla, revisa títulos cortos y largos, con póster y sin póster.

## Antes de publicar

1. Trae lo último de `main`: Jose también edita desde `/keystatic`.
2. Corre `npm ci` (la primera vez) y `npm run build`.
3. Léele la reseña y la calificación, y publica cuando diga que sí.
4. Haz push a `main`, espera a que Vercel termine y revisa la página en https://www.joseshota.net/cine.

No cambies el diseño, el código ni otras secciones si no lo pide.

## Recomendaciones de películas

Lee primero `src/content/cine/`: sus calificaciones y reseñas son su perfil de gustos. Antes de recomendar algo, verifica que esté disponible en México en los servicios que él mencione. Si no lo puedes confirmar, dilo.
