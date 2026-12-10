import type { APIRoute } from 'astro';

export const prerender = true;

const publicSiteUrl = process.env.SITE_URL;
const sitemapBase = publicSiteUrl ? (publicSiteUrl.endsWith('/') ? publicSiteUrl : `${publicSiteUrl}/`) : undefined;
const body = [
  'User-agent: *',
  'Allow: /',
  'Disallow: /api/',
  ...(sitemapBase ? [`Sitemap: ${new URL('sitemap-index.xml', sitemapBase).toString()}`] : []),
].join('\n');

export const GET: APIRoute = () => new Response(body, {
  headers: { 'Content-Type': 'text/plain; charset=utf-8' },
});
