# joseshota.net: guía para Claude

Sitio personal de Jose Shōta, bilingüe (español e inglés). Está hecho en Astro y Vercel lo publica solo con cada push a `main`. Jose también edita desde `/keystatic`.

## Cómo trabajamos

Jose trabaja por voz: conversa y tú actualizas el sitio.

- Respuestas cortas, sin rutas de archivos ni código, y una pregunta a la vez.
- Escribe como él habla. Ordena sus palabras, no las adornes, y no agregues opiniones que no haya dicho.
- El dictado confunde nombres. Verifica títulos, autores y personajes, y dile qué corregiste.
- Si corrige cómo quedó algo, cambia el texto y agrega la regla a esta guía para la próxima vez.
- Si pide varias cosas, hazlas en orden y avísale cuando cada una esté lista.
- Este repositorio es público: no guardes aquí nada privado.

## Las secciones

Cada entrada es un archivo en `src/content/<carpeta>/<slug>.mdoc`. Los campos exactos están en `keystatic.config.ts`. Las entradas `ejemplo-*` y `manual-de-formatos` son muestras en borrador: no las publiques.

| Sección | Carpeta | Qué va ahí | Qué preguntarle si falta |
| --- | --- | --- | --- |
| Bitácora | `bitacora` | Ideas, ensayos y poemas | Título y "estado mental": archivo, brillo, sombra o glitch |
| Cinemateca | `cine` | Películas vistas | Calificación, cuándo la vio, qué se le quedó |
| Biblioteca | `libros` | Lo que lee y leyó | Avance en %, fechas, calificación al terminar, citas con página |
| Estudio | `estudio` | Su plan de aprendizaje | Tema, área, avance en %, recursos |
| Recomendaciones | `recomendaciones` | Música, cine, libros, lugares, sitios, objetos | Por qué lo recomienda |
| Curaduría | `curaduria` (YAML) | Colecciones de música y, debajo, su diario de escucha | Por qué está cada canción |
| Museo | `museo` (YAML) | Videos. El más reciente lleva el `orden` más alto y sale primero | Enlace de YouTube |
| Lobby y Sobre | `ajustes`, `sobre` | Bienvenida y presentación | |

- **Poemas:** respeta cada palabra, cada verso y su puntuación. Un salto de verso se escribe con `\` al final de la línea. No corrijas ni traduzcas si no lo pide.
- **Libros:** al avanzar, actualiza la misma entrada. `estado` es `leyendo`, `terminado`, `abandonado` o `por-leer`. La calificación solo se muestra cuando ya no está leyéndolo.
- **Estudio:** `estado` es `explorando`, `en-curso`, `dominado` o `pausa`.
- **Traducciones:** los escritos personales (la Bitácora y los textos del Museo) se quedan en su idioma original. Solo se traducen las reseñas y los comentarios sobre estudio o libros. Si Jose pide traducir un texto de la Bitácora, crea otra entrada con el otro `idioma` y `traduccionDe` apuntando a la original.
- **Imágenes:** usa las que él adjunte, en `src/assets/<carpeta>/<slug>/`.

## Museo

La sala es un pasillo: al deslizar, el visitante camina y gira hacia la pared donde cuelga cada pieza. Los videos y las publicaciones de Instagram comparten el mismo pasillo: los videos van del más reciente al más viejo según su fecha en YouTube, repartidos entre las publicaciones más nuevas, y las demás siguen hasta el fondo, de la más nueva a la más vieja. Se colocan solas; no hay que acomodar nada a mano. Cada obra cuelga completa, con un marco de su propia forma: nunca se recorta para que quepa. Se recorre deslizando o con los botones Anterior / Siguiente. En pantalla solo van los botones: Jose no quiere línea de progreso, ni número de avance, ni letreros. Los botones se esconden mientras se camina y regresan al detenerse; el que se está tocando se queda a la vista. En laptop además se camina a pie con el teclado: ↑ ↓ avanzan sin parar mientras estén apretadas, ← → giran la vista libremente y se queda en el ángulo donde las sueltes (nunca se acomoda sola frente a una obra), y Shift apura el paso. En teléfono y tablet se hace lo mismo manteniendo apretada una cruz de flechas en la esquina, junto a los botones (`src/lib/museo/cruz.ts`). El código está en `src/lib/museo/` y `src/components/VideoHall.astro`. El botón Sala / Mazo cambia a las tarjetas, y quien pide menos movimiento en su dispositivo entra directo al Mazo. El estilo de Jose (colores, letra, textos) se respeta salvo que él pida cambiarlo.

**La fluidez va antes que el diseño.** Si un efecto hace más lento el recorrido, se quita. Mientras la cámara camina no se cargan imágenes grandes, no se cambian textos de más ni se animan sombras o desenfoques. Solo están colgadas las piezas cercanas (`CERCA` en `sala.ts`), así que el pasillo puede tener cientos; en saltos largos se apaga la luz y se abre casi al llegar.

**Entrada:** la sala se arma a oscuras, con solo el letrero a la vista, y la luz se prende una vez, cuando ya están la letra y las primeras fotos (`.is-lista`). Nada debe aparecer a medias, amontonado ni brincar de lugar al abrir.

**Luces:** el pasillo está en penumbra y cada obra despierta con su lámpara cuando el visitante se acerca (`despierta()` en `src/lib/museo/paredes.ts`). Depende solo de la distancia, así que no le cuesta nada al recorrido.

**Pasos:** se oyen las pisadas al ritmo de la caminata, con el eco del mismo pasillo. No son grabaciones: se construyen al cargar la página (`src/lib/museo/pasos.ts`; el volumen es `NIVEL`). Obedecen al volumen y al silencio del reproductor.

**Música:** suena desde un solo punto, la entrada. Al alejarse baja, pierde brillo y retumba, poco a poco a lo largo de todo el pasillo: a la mitad la canción todavía se reconoce y al fondo queda su eco. Se estira sola si hay más piezas (`src/lib/museo/eco.ts`; las distancias están en `distancia()`). Para poder ponerle eco, el Museo pide las canciones por `/eco/…`, que `vercel.json` trae de `media.joseshota.net`; si eso fallara, la música solo baja de volumen. Fuera del Museo suena normal.

**Sonido en el teléfono:** que no se trabe va antes que todo. En teléfono y tablet el eco es una versión ligera (`salaLigera()` en `eco.ts`), ajustada para sonar casi igual que la de laptop con la tercera parte del trabajo. La música y los pasos comparten un solo audio (`abrirAudio()` en `src/lib/player.js`), que en el teléfono guarda más sonido por adelantado. Si cambias el eco de laptop, vuelve a ajustar el ligero.

**Instagram:** su cuenta es @eljosepromedio. Jose elige qué se publica: la lista `ELEGIDAS`, al inicio de `scripts/instagram.mjs`, tiene las fechas (hora de Cancún, como se leen en el Museo). Lo que no está en la lista no aparece, tampoco lo nuevo; si pide agregar o quitar una, cambia la lista y corre la tarea. La tarea `.github/workflows/instagram.yml` corre cuatro veces al día; las que él borra de Instagram se quitan. No edites a mano `src/content/instagram/` ni `public/instagram/`: los escribe la tarea.

- Necesita una cuenta de Creador o Empresa y el permiso guardado en GitHub como secreto `INSTAGRAM_TOKEN`. Ese permiso nunca va en el repositorio ni en el chat.
- El permiso sale de una app de Meta con el caso de uso de Instagram ("Unified login", el único que Meta da a las apps nuevas). Ese permiso no caduca. Si la tarea falla porque Jose lo quitó o cambió algo en Meta, genera uno nuevo y reemplaza el secreto.
- GitHub apaga las tareas programadas si el repositorio pasa 60 días sin cambios; se vuelve a encender en la pestaña Actions.

## Portadas de la Curaduría

Las originales pesan hasta varios megas, así que el sitio muestra versiones ligeras (`public/portadas/`). Al agregar canciones o una colección, corre `npm run portadas`; mientras no se corra, se usa la original. Se nombran por su dirección (`src/lib/portadas.js`), no a mano.

## Diario de escucha (Last.fm)

Debajo de las colecciones de la Curaduría sale lo que Jose escucha, con los últimos 30 días y los últimos 12 meses. El Lobby muestra su última canción en `ÚLTIMA_ESCUCHA`; `SONANDO` es otra cosa: lo que el visitante pone en el reproductor.

- Jose registra su música en Last.fm (`Jose_Shota`). Desde el 1 de diciembre de 2026, Last.fm pide una cuenta Pro para leer datos desde otra página y no permite usar sus portadas. Por eso eligió leerlos de ListenBrainz, que es gratis y copia solo lo que llega a su Last.fm. No hace falta ninguna clave. Su usuario ahí es `joseshota`.
- La tarea `.github/workflows/escucha.yml` corre cada mañana `scripts/escucha.mjs`, que escribe `src/data/escucha.json`, `src/data/anuario/` y `public/escucha/`. No los edites a mano. Si esos archivos no existen, el sitio no muestra nada de esto.
- Se puede contar por reproducciones, por días distintos en que volvió a algo o por minutos. Los minutos son aproximados: salen de lo que dura cada grabación, o del tiempo hasta la siguiente.
- Si repite una canción de verdad, cuenta cada vez. Solo se descarta el registro doble: la misma canción otra vez en menos de 30 segundos.
- Una canción cuenta como una sola aunque llegue escrita de varias formas ("Empire Ants" y "Empire Ants (feat. Little Dragon)", "Yuzu" y "YUZU (Prod. Zavalah)"): basta que coincidan el título y un artista (`cancionesDe()`, en `scripts/escucha/diario.mjs`).
- Lo que escucha en YouTube llega sucio: canciones registradas dos veces, noticias y nombres de canales. `ordenarCrudas()`, en `scripts/escucha/limpiar.mjs`, lo limpia: solo cuenta lo que tiene disco o ficha en MusicBrainz, o es de un artista que sí los tiene. Si algo sale mal atribuido, se corrige ahí, no en los datos.
- Lo que pone en YouTube desde la tele no llega a Last.fm, porque ahí no hay nada que lo registre. Se agrega a mano: Jose descarga su historial en https://takeout.google.com (YouTube, solo "historial"), manda el archivo `historial de reproducciones.html` y se corre `node scripts/tele.mjs <archivo>`. Eso escribe `src/data/tele.json`, que la tarea de cada mañana suma sin contar dos veces lo que ya estaba. El historial completo es privado: nunca se guarda en el repositorio, ahí solo entra la música.
- Si dejan de llegar canciones, revisa primero que su Last.fm siga conectado en https://listenbrainz.org/settings/music-services/details/ y que no tenga oculta su actividad reciente en Last.fm.
- El diseño está en `src/components/Escucha.astro`.

**El CD del año** (`/musica/2026`) es su resumen anual, pensado para melómanos. Jose es de CD, no de vinilo: nada de surcos, agujas ni Lado A y Lado B. Es un CD que se lee de adentro hacia afuera, donde cada vuelta es una semana y el brillo son las canciones de cada hora, con pistas numeradas y una pista oculta al final. Se graba solo cada diciembre, se cierra la primera semana de enero y ya no cambia; cada año tiene su propia página, y se entra desde el diario.

- Las cuentas están en `scripts/escucha/anuario.mjs`, el dibujo en `src/lib/cd.ts`, la página en `src/views/AnuarioView.astro` y las tres historias para Instagram en `src/lib/historiasMusica.ts`.
- Un disco cuenta como completo si sonaron seguidas al menos 9 de cada 10 pistas. Los países, los años y el número de pistas vienen de MusicBrainz, que contesta despacio; si falla, se queda lo del día anterior.

**Portadas:** que no falte ninguna. La tarea las busca en Cover Art Archive y luego en Deezer. Si un disco no está en ninguno, sale con su inicial y la tarea escribe el nombre que debe llevar la imagen: búscala (casi siempre está en el Bandcamp del artista) o usa la que Jose mande, y guárdala en `public/escucha/propias/`. Las de esa carpeta van primero.

## Cinemateca (películas)

Cada película es un archivo en `src/content/cine/<slug>.mdoc`. Usa `mujercitas.mdoc` y `duna-parte-tres.mdoc` como modelo. Campos:

- `titulo`: título con el que se estrenó en México. Entre comillas si lleva dos puntos.
- `tituloOriginal`, `anio`, `direccion`, `pais`: verifícalos en la web, no de memoria.
- `vista`: fecha en que la vio (AAAA-MM-DD). El sitio muestra el día exacto. Si solo recuerda una fecha aproximada, usa una estimación y díselo.
- `calificacion`: la que él diga, de 1 a 5, con un decimal como máximo.
- `poster`: opcional. Usa las imágenes que Jose adjunte: guárdalas en `src/assets/cine/<slug>/poster.<ext>` y apunta a `../../assets/cine/<slug>/poster.<ext>`. Sin póster, el sitio muestra la primera letra.
- `frase`: opcional. La línea que sale en las tarjetas para redes, siempre con palabras de la reseña y sin spoilers. Si falta, se usa el inicio de la reseña. Si Jose escribió la frase en inglés, se queda en inglés también en la tarjeta en español: no la traduzcas.
- `idioma: es` y `borrador: false` al publicar. Con `borrador: true` no aparece en el sitio.

## Cómo escribir las reseñas

- En español, en primera persona y con sus palabras. Él las dicta, a veces en inglés; se traducen y se ordenan, no se adornan.
- Que suenen naturales, como él piensa: ideas conectadas, sin pausas ni frases cortadas que se sientan robóticas. Sus palabras ("peli", "para mí", "me quedé impactado") se quedan; quita solo las muletillas del dictado. La referencia es `duna-parte-tres.mdoc`.
- Que no suenen a dictado: une frases, quita repeticiones y rodeos ("creo que es", "es entender") y mejora solo lo esencial. Sus ideas no cambian. Para libros, la referencia es `riesgo-calculado.mdoc`.
- No agregues opiniones, escenas ni elogios que él no haya dicho.
- El dictado confunde nombres (por ejemplo, "Reagan" era *Ray Gunn*). Verifica títulos, personajes y actores, y dile qué corregiste.
- Si la reseña se queda general, hazle una sola pregunta: qué escena o momento se le quedó.
- Los detalles de la trama van dentro de `{% Spoiler aviso="..." %} ... {% /Spoiler %}`.
- Si cambia de opinión sobre una calificación, actualiza la película que ya existe; no crees otra.

## Versión en inglés

Toda reseña lleva su traducción. El español va en `src/content/cine/<slug>.mdoc` y el inglés en `src/content/cine/<slug>/resenaEn.mdoc` (solo el texto, sin encabezado). En el archivo principal se agregan `tituloEn` y, si hace falta, `fraseEn`. La calificación, la fecha y el póster se comparten. En la Biblioteca es igual, con el inglés en `src/content/libros/<slug>/notasEn.mdoc` y `tituloEn` en el archivo principal.

- Traduce con su voz: natural, sin adornar ni agregar nada. Si él dictó en inglés, usa sus propias palabras.
- Usa los títulos oficiales en inglés, también dentro del texto.
- Si cambia una versión, actualiza la otra. Los spoilers van marcados en las dos.

## Tarjetas para compartir

Cada reseña genera sola tres imágenes al construir el sitio: historia, publicación y vista previa del enlace. La plantilla está en `src/lib/tarjeta.ts` y los botones en `src/components/Compartir.astro`. No hay que subir nada a mano; si cambias la plantilla, revisa títulos cortos y largos, con póster y sin póster.

También se genera la reseña completa en historias de Instagram, con estilo editorial (`src/lib/resena.ts`). Si el texto es largo se reparte en varias, y los spoilers van en páginas aparte con su aviso. Lo primero es que el texto se lea completo.

## Antes de publicar

1. Trae lo último de `main`: Jose también edita desde `/keystatic`.
2. Corre `npm ci` (la primera vez) y `npm run build`.
3. Léele el texto nuevo y publica cuando diga que sí.
4. Haz push a `main`, espera a que Vercel termine y revisa la página en https://www.joseshota.net.

No cambies el diseño, el código ni otras secciones si no lo pide.

## Qué película ver

Lee primero `src/content/cine/`: sus calificaciones y reseñas son su perfil de gustos. Antes de recomendar algo, verifica que esté disponible en México en los servicios que él mencione. Si no lo puedes confirmar, dilo.

## Pendientes

Actualiza esta lista al terminar algo.

- [x] Ajustar la redacción de las reseñas para que suenen más naturales, en español y en inglés.
- [x] Diario de escucha: lo que oye en Last.fm, en la Curaduría y en el Lobby, y el CD de su 2026.
- [x] Biblioteca: lo que está leyendo y calificaciones de libros.
- [x] Museo: conectar la cuenta de Instagram.
- [ ] Bitácora: publicar ideas y poemas.
- [ ] Recomendaciones y plan de estudio: las primeras entradas.
- [ ] Probar los botones de compartir en su teléfono con Instagram.
