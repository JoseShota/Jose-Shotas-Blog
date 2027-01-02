import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import markdoc from '@astrojs/markdoc';
import keystatic from '@keystatic/astro';
import sitemap from '@astrojs/sitemap';
import vercel from '@astrojs/vercel';
import tailwindcss from '@tailwindcss/vite';

// El sitio vive en Vercel con dominio propio. Todas las páginas se generan
// estáticas; solo el editor (/keystatic) corre como función en Vercel.
export default defineConfig({
  site: 'https://www.joseshota.net',
  trailingSlash: 'ignore',
  compressHTML: true, // conserva los espacios entre palabras y etiquetas
  build: { format: 'directory' },
  adapter: vercel(),
  integrations: [
    react(),
    markdoc(),
    keystatic(),
    sitemap({
      filter: (page) => !page.includes('/keystatic'),
      i18n: { defaultLocale: 'es', locales: { es: 'es', en: 'en' } },
    }),
  ],
  redirects: {
    '/cv': '/bitacora',
    '/en/cv': '/en/bitacora',
  },
  vite: {
    // que el diseño salga igual en teléfonos y navegadores de hace unos años
    build: { cssTarget: ['chrome87', 'edge88', 'firefox78', 'safari14', 'ios14'] },
    plugins: [tailwindcss()],
    // el API del editor usa módulos virtuales de Astro: no pre-empaquetar
    optimizeDeps: { exclude: ['@keystatic/astro'] },
  },
});
