// Limpia lo que llega de Last.fm y YouTube: deja solo música, con cada cosa a nombre de quien es.
const ZONA = 'America/Cancun';
const formato = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
/** Segundos → { dia: 'AAAA-MM-DD', hora: 0-23 } en la hora de Jose */
export function cuando(ts) {
  const p = Object.fromEntries(formato.formatToParts(new Date(ts * 1000)).map(({ type, value }) => [type, value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) };
}
export const diaDe = (ts) => cuando(ts).dia;

const DOBLE = 30; // segundos: nadie termina una canción y la repite en menos
/** Hay discos donde todas las pistas se llaman igual: "untitled" */
export const SIN_NOMBRE = /^\[?(untitled|sin t[ií]tulo|\.+|-+)\]?$/i;

export const EDICION = /\s*[([][^)\]]*(deluxe|remaster|edition|edici[oó]n|anniversary|aniversario|expanded|bonus)[^)\]]*[)\]]/gi;
export const limpio = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const sumar = (mapa, k, n = 1) => mapa.set(k, (mapa.get(k) ?? 0) + n);
export const masUsado = (mapa) => [...mapa].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

// Lo que llega de YouTube viene sucio: "Blonded — Frank Ocean - Nights (Official Audio)"
const CANAL = /\s*[-:]\s*(topic|tema)$/i;
const ADORNO = /\s*[([][^)\]]*(official|oficial|visualizer|lyric|letra|\bvideo\b|\baudio\b)[^)\]]*[)\]]/gi;
const COLABORAN = /\s*(?:,|\/|•|&|@|\s(?:x|y|and|with|feat\.?|ft\.?|featuring)\s)\s*/i;
const sinInvitados = (s) => s.split(/\s+(?:feat\.?|ft\.?|featuring)\s+/i)[0].trim(); // "Röyksopp feat. Jamie Irrepressible" → Röyksopp
const palabras = (e) => new Set(limpio(`${e.artista} ${e.cancion}`).match(/[\p{L}\p{N}]+/gu));

/** Las palabras del título, sin las de su artista ni lo que va entre paréntesis */
function palabrasDelTitulo(titulo, artista) {
  const de = (s) => limpio(s).match(/[\p{L}\p{N}]+/gu) ?? [];
  const suyas = new Set(de(artista)), corto = de(titulo.replace(/[([][^)\]]*[)\]]/g, ' '));
  const quedan = corto.filter((p) => !suyas.has(p));
  return new Set(quedan.length ? quedan : corto.length ? corto : de(titulo));
}
/**
 * De lo visto en YouTube, lo que no llegó por Last.fm. Quita lo que ya está en `registros` con el
 * mismo título y casi a la misma hora, y también si mientras sonaba se registró otra cosa: son las
 * pistas de un disco completo, o algo que oía en otro lado. Todo viene como lo da ListenBrainz;
 * `duration_played` es lo que duró puesto.
 */
export function sinRegistro(vistas, registros) {
  const orden = registros.toSorted((a, b) => a.listened_at - b.listened_at);
  let desde = 0;
  return vistas.toSorted((a, b) => a.listened_at - b.listened_at).filter((v) => {
    const { track_name: visto, additional_info: info } = v.track_metadata;
    const dura = Math.min(info?.duration_played ?? 240, 240);
    while (orden[desde]?.listened_at < v.listened_at - 600) desde++;
    for (let i = desde; orden[i]?.listened_at <= v.listened_at + 600; i++) {
      const pasaron = orden[i].listened_at - v.listened_at;
      if (pasaron >= -3 && pasaron <= dura - 4) return false;
      const { artist_name: artista, track_name: titulo } = orden[i].track_metadata;
      const a = palabrasDelTitulo(titulo, artista), b = palabrasDelTitulo(visto, artista);
      if ([...a].filter((p) => b.has(p)).length >= 0.6 * Math.min(a.size, b.size)) return false;
    }
    return true;
  });
}

/** De la respuesta de ListenBrainz a lo que hace falta aquí */
function leerEscucha({ listened_at, track_metadata: m }) {
  const info = m.additional_info ?? {}, ficha = m.mbid_mapping ?? {};
  const album = m.release_name?.trim() || null;
  const creditos = ficha.artists?.map((a) => a.artist_credit_name) ?? [];
  const artista = creditos[0] || sinInvitados(m.artist_name.replace(CANAL, ''));
  return {
    ts: listened_at,
    ...cuando(listened_at),
    crudo: m.artist_name,
    titulo: m.track_name,
    artista, // el principal: con él se agrupa
    firma: sinInvitados(ficha.artists?.map((a) => a.artist_credit_name + (a.join_phrase ?? '')).join('') || artista), // como se muestra: "Khruangbin & Leon Bridges"
    creditos,
    grabacion: ficha.recording_mbid ?? null,
    mbids: ficha.artist_mbids ?? [], // en el mismo orden que `creditos`
    lanzamiento: ficha.release_mbid ?? info.lastfm_release_mbid ?? null,
    cancion: (!album && ficha.recording_name) || m.track_name.replace(ADORNO, '').trim() || m.track_name,
    album,
    segura: Boolean(album || creditos.length), // un disco o una ficha en MusicBrainz: es música
    portadas: [ficha.caa_release_mbid, info.lastfm_release_mbid, info.release_mbid].filter(Boolean),
  };
}

/**
 * Deja solo la música, con cada cosa a nombre de quien es. `crudas` va de la más nueva a la más vieja.
 * - A veces una canción se registra dos veces casi al mismo tiempo: cuenta una. Si Jose la repite de
 *   verdad, el segundo registro llega cuando terminó la primera, y esa sí cuenta.
 * - Lo de YouTube además llega con dos nombres distintos en el mismo segundo: queda el más claro.
 * - Los videos que no son música (noticias, entrevistas) no traen disco ni ficha, y su canal
 *   tampoco aparece en ninguna canción que sí los traiga: no cuentan.
 */
export function ordenarCrudas(crudas) {
  const unicas = [];
  for (const l of crudas) {
    if (!l.track_metadata?.track_name || !l.track_metadata?.artist_name) continue;
    const e = leerEscucha(l), otra = unicas.at(-1);
    if (otra && otra.ts - e.ts <= DOBLE && e.titulo === otra.titulo && e.crudo === otra.crudo && !SIN_NOMBRE.test(e.titulo)) continue;
    if (otra && !e.album && !otra.album && otra.ts - e.ts <= 3) {
      const a = palabras(e), b = palabras(otra);
      if ([...a].filter((x) => b.has(x)).length >= 0.6 * Math.min(a.size, b.size)) {
        const largo = (x) => (x.segura ? 0 : 1000) + x.artista.length + x.cancion.length;
        if (largo(e) < largo(otra)) unicas[unicas.length - 1] = e;
        continue;
      }
    }
    unicas.push(e);
  }

  // Artistas de los que sí hay certeza. Un canal que siempre es del mismo artista cuenta como él (remhq → R.E.M.)
  const conocidos = new Map(), canales = new Map(), conFicha = new Set();
  for (const e of unicas) {
    if (!e.segura) continue;
    for (const n of [e.artista, ...e.creditos]) conocidos.set(limpio(n), n);
    for (const n of e.creditos) conFicha.add(limpio(n));
    if (e.creditos.length) sumar(canales.get(limpio(e.crudo)) ?? canales.set(limpio(e.crudo), new Map()).get(limpio(e.crudo)), e.artista);
  }
  for (const [canal, artistas] of canales) {
    const total = [...artistas.values()].reduce((a, b) => a + b, 0), dueno = masUsado(artistas);
    if (total >= 3 && artistas.get(dueno) >= 0.8 * total) conocidos.set(canal, dueno);
  }
  const conocido = (n) => conocidos.get(limpio(n));
  const quienes = (texto) => texto.split(COLABORAN).map(conocido).filter(Boolean);
  const nombre = (n) => ({ artista: n, firma: n });

  return unicas.flatMap((e) => {
    if (e.segura) {
      if (e.creditos.length) return [e];
      // sin ficha: "Cráneo & FNTXY & $kyhook" es un disco de Cráneo, con invitados
      const [primero, ...mas] = e.artista.split(COLABORAN);
      if (!mas.length || conFicha.has(limpio(e.artista)) || !conFicha.has(limpio(primero))) return [{ ...e, creditos: [e.artista] }];
      return [{ ...e, artista: conocido(primero), creditos: [conocido(primero), ...mas.filter((n) => conFicha.has(limpio(n))).map(conocido)] }];
    }
    const [, antes, despues] = e.cancion.match(/^(.+?)\s+[-–—]\s+(.+)$/) ?? [];
    // al revés, con el artista al final: "The American Dawn — Her - The American Dawn"
    if (antes && limpio(despues) === limpio(e.artista) && (conocido(antes) || conocido(despues))) return [{ ...e, ...nombre(conocido(despues) ?? despues), creditos: [conocido(despues) ?? despues], cancion: antes }];
    // "canal — Frank Ocean - Nights"
    if (antes && quienes(antes).length) return [{ ...e, ...nombre(conocido(antes) ?? antes), creditos: quienes(antes), cancion: despues }];
    // "Mi Compa el Chino x Cráneo — YUZU"
    if (quienes(e.artista).length) return [{ ...e, ...nombre(conocido(e.artista) ?? e.artista), creditos: quienes(e.artista) }];
    // al revés: "ENERGIZATE — Cráneo • TAYKO • Veztalone"
    if (conocido(e.cancion.split(COLABORAN)[0])) return [{ ...e, ...nombre(conocido(e.cancion) ?? e.cancion), creditos: quienes(e.cancion), cancion: e.artista }];
    return [];
  });
}
