// @ts-check
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

const siteUrl = process.env.SITE_URL;
const isStaticDeploy = process.env.STATIC_DEPLOY === '1';
const basePath = process.env.BASE_PATH || undefined;

export default defineConfig({
  site: siteUrl ?? 'https://idraulicabertolino.example',
  base: basePath,
  output: isStaticDeploy ? 'static' : 'server',
  adapter: isStaticDeploy ? undefined : node({ mode: 'standalone' }),
  integrations: siteUrl ? [sitemap()] : [],
  vite: {
    plugins: [tailwindcss()],
  },
});
