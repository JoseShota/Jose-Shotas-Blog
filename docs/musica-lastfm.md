# Plan: lo que escucha Jose, con Last.fm

## Lo que ya se sabe

- Jose lleva su diario de música en **Last.fm**. Escucha sobre todo archivos propios en Poweramp (Android), y también YouTube y Bandcamp.
- Se describe como alguien de **escucha lenta**. Conviene destacar los álbumes a los que vuelve, no la cantidad de reproducciones.
- La sección de música ya se llama "CURADURÍA / ESCUCHA_LENTA" y tiene dos colecciones suyas. Esto se suma; no las reemplaza.
- El Lobby ya tiene una línea "SONANDO" (`#now-playing` en `src/views/LobbyView.astro`), que muestra lo que suena en el reproductor del sitio. Lo de Last.fm necesita su propia línea para no confundirse.

## Preguntas para Jose (una a la vez)

1. ¿Cuál es tu usuario de Last.fm?
2. ¿Llegan bien a Last.fm las canciones de Poweramp, YouTube y Bandcamp, o alguna se pierde?
3. ¿Qué quieres mostrar: lo que suena ahora, los álbumes del mes, o las dos cosas?
4. ¿Te parece bien que cualquiera vea en tiempo real lo que escuchas, o prefieres mostrarlo con retraso?

## Lo que Jose hace una vez

1. Crear una clave de API en https://www.last.fm/api/account/create.
2. Guardarla él mismo en Vercel como `LASTFM_API_KEY`, y su usuario como `LASTFM_USER`. La clave no va en el chat ni en el repositorio.

## Propuesta técnica

- Una ruta de servidor, `src/pages/api/escuchando.json.ts`, con `export const prerender = false`. Lee las variables de entorno y consulta `https://ws.audioscrobbler.com/2.0/` con `format=json`.
  - `user.getRecentTracks` (`limit=1`): la canción que suena trae la marca `nowplaying`. Si no hay, se muestra la última escuchada.
  - `user.getTopAlbums` (`period=1month`): los álbumes del mes. Otros periodos: `7day`, `3month`, `6month`, `12month`, `overall`.
- Estas lecturas solo piden la clave, sin iniciar sesión.
- Guardar la respuesta en caché en Vercel (por ejemplo, 60 segundos para la canción y varias horas para los álbumes) para no exceder los límites de Last.fm.
- El navegador del visitante solo habla con joseshota.net, así se cumple el "sin rastreadores" del pie de página. Ojo con las portadas: si se cargan directo de Last.fm, el visitante sí se conecta a otro sitio.
- Si Last.fm no responde o falta la clave, la línea se oculta y el sitio sigue igual.
- Todo en español y en inglés, con el estilo de la cueva.

## Antes de construir

- Leer los términos de la API (https://www.last.fm/api/tos): uso no comercial, enlaces a Last.fm y uso de las portadas. No se pudieron revisar al escribir este plan.
- Enseñarle a Jose un boceto antes de publicarlo.
