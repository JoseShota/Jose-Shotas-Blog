// Colecciones que Astro lee de los archivos que escribe el editor (Keystatic).
import { readdirSync } from 'node:fs';
import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const idioma = z.enum(['es', 'en', 'mix']).default('es');
const borrador = z.boolean().default(false);
// Calificación de 1 a 5 con un decimal. Vacía (o 0 en entradas viejas) = sin calificar.
const calificacion = z.preprocess(
  (v) => (v === '' || v === null || v === undefined || Number(v) === 0 ? undefined : Number(v)),
  z.number().min(1).max(5).transform((n) => Math.round(n * 10) / 10).optional(),
);
const fechaOpcional = z.coerce.date().optional().nullable();

const mdoc = (dir: string) => glob({ pattern: '**/*.mdoc', base: `./src/content/${dir}` });
const yaml = (dir: string) => glob({ pattern: '**/*.yaml', base: `./src/content/${dir}` });

const bitacora = defineCollection({
  loader: mdoc('bitacora'),
  schema: ({ image }) =>
    z.object({
      titulo: z.string(),
      fecha: z.coerce.date(),
      idioma,
      borrador,
      estado: z.enum(['archivo', 'brillo', 'sombra', 'glitch']).default('archivo'),
      resumen: z.string().optional().default(''),
      portada: image().optional().nullable(),
      traduccionDe: z.string().optional().nullable(),
    }),
});

const cine = defineCollection({
  loader: glob({ pattern: '*.mdoc', base: './src/content/cine' }),
  schema: ({ image }) =>
    z.object({
      titulo: z.string(),
      tituloOriginal: z.string().optional().default(''),
      anio: z.number().optional().nullable(),
      direccion: z.string().optional().default(''),
      pais: z.string().optional().default(''),
      vista: z.coerce.date(),
      calificacion,
      poster: image().optional().nullable(),
      frase: z.string().optional().default(''),
      tituloEn: z.string().optional().default(''),
      fraseEn: z.string().optional().default(''),
      idioma,
      borrador,
    }),
});

// El texto en inglés vive junto a su entrada: src/content/cine/<película>/resenaEn.mdoc
// y src/content/libros/<libro>/notasEn.mdoc
const textoEn = (dir: string, archivo: string) =>
  defineCollection({
    loader: glob({
      pattern: `*/${archivo}.mdoc`,
      base: `./src/content/${dir}`,
      generateId: ({ entry }) => entry.split('/')[0],
    }),
    schema: z.object({}),
  });
const cineEn = textoEn('cine', 'resenaEn');
const librosEn = textoEn('libros', 'notasEn');

const libros = defineCollection({
  loader: glob({ pattern: '*.mdoc', base: './src/content/libros' }),
  schema: ({ image }) =>
    z.object({
      titulo: z.string(),
      autor: z.string().optional().default(''),
      anio: z.number().optional().nullable(),
      estado: z.enum(['leyendo', 'terminado', 'abandonado', 'por-leer']).default('leyendo'),
      progreso: z.number().min(0).max(100).optional().nullable(),
      inicio: fechaOpcional,
      fin: fechaOpcional,
      calificacion,
      portada: image().optional().nullable(),
      citas: z.array(z.object({ cita: z.string(), pagina: z.string().optional().default('') })).default([]),
      tituloEn: z.string().optional().default(''),
      idioma,
      borrador,
    }),
});

const estudio = defineCollection({
  loader: mdoc('estudio'),
  schema: z.object({
    tema: z.string(),
    area: z.string().optional().default(''),
    estado: z.enum(['explorando', 'en-curso', 'dominado', 'pausa']).default('en-curso'),
    progreso: z.number().min(0).max(100).optional().nullable(),
    inicio: z.coerce.date(),
    recursos: z
      .array(
        z.object({
          titulo: z.string(),
          url: z.string().optional().nullable(),
          tipo: z.enum(['libro', 'curso', 'video', 'articulo', 'otro']).default('otro'),
        })
      )
      .default([]),
    idioma,
    borrador,
  }),
});

const recomendaciones = defineCollection({
  loader: mdoc('recomendaciones'),
  schema: ({ image }) =>
    z.object({
      titulo: z.string(),
      tipo: z.enum(['musica', 'cine', 'libro', 'lugar', 'web', 'objeto', 'otro']).default('otro'),
      creador: z.string().optional().default(''),
      enlace: z.string().optional().nullable(),
      imagen: image().optional().nullable(),
      fecha: z.coerce.date(),
      idioma,
      borrador,
    }),
});

const curaduria = defineCollection({
  loader: yaml('curaduria'),
  schema: z.object({
    titulo: z.string(),
    tituloEn: z.string().optional().default(''),
    pistas: z.enum(['vol1', 'vol2']),
    orden: z.number().default(1),
    portadaUrl: z.string().optional().default(''),
    descripcion: z.string().optional().default(''),
    descripcionEn: z.string().optional().default(''),
    notas: z.array(z.object({ pista: z.number(), nota: z.string() })).default([]),
  }),
});

const museo = defineCollection({
  loader: yaml('museo'),
  schema: z.object({
    titulo: z.string(),
    youtube: z.string(),
    fecha: z.coerce.date(), // cuándo salió en YouTube: decide su lugar en el pasillo
    descripcion: z.string().optional().default(''),
    descripcionEn: z.string().optional().default(''),
  }),
});

// Las escribe scripts/instagram.mjs (tarea automática de GitHub); no se editan a mano.
const publicaciones = yaml('instagram');
const instagram = defineCollection({
  loader: {
    ...publicaciones,
    // con la carpeta vacía, Astro conserva en caché las publicaciones borradas y el sitio no se construye
    load: async (ctx) => {
      const archivos = readdirSync(new URL('src/content/instagram/', ctx.config.root));
      if (!archivos.some((f) => f.endsWith('.yaml'))) return ctx.store.clear();
      return publicaciones.load(ctx);
    },
  },
  // las fotos ya vienen listas en public/instagram/<id>/: 1.webp, 2.webp… y mini.webp
  schema: z.object({
    fecha: z.coerce.date(),
    usuario: z.string(),
    enlace: z.string().url(),
    tipo: z.enum(['foto', 'album', 'reel']),
    texto: z.string().default(''),
    alt: z.string().default(''),
    color: z.array(z.number()).length(3),
    fotos: z.array(z.tuple([z.number(), z.number()])).min(1), // ancho y alto de cada una
  }),
});

const ajustes = defineCollection({
  loader: yaml('ajustes'),
  schema: z.object({
    correo: z.string().optional().default(''),
    bienvenida: z.string().optional().default(''),
    bienvenidaEn: z.string().optional().default(''),
  }),
});

const sobre = defineCollection({
  loader: mdoc('sobre'),
  schema: z.object({ titulo: z.string() }),
});

export const collections = { bitacora, cine, cineEn, libros, librosEn, estudio, recomendaciones, curaduria, museo, instagram, ajustes, sobre };
