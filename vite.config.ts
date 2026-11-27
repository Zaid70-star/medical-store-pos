import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'social-meta-absolute-url',
        transformIndexHtml(html: string) {
          const rawAppUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
          if (!rawAppUrl || !/^https?:\/\//i.test(rawAppUrl)) {
            return html;
          }
          const updatedHtml = html.replace(
            /(["'])(\/(?:src\/assets\/images|assets)\/shifapos_share_card_[^"']+\.jpg)\1/g,
            (_match, quote, relPath) => `${quote}${rawAppUrl}${relPath}${quote}`
          );
          return {
            html: updatedHtml,
            tags: [
              {
                tag: 'link',
                attrs: { rel: 'canonical', href: `${rawAppUrl}/` },
                injectTo: 'head',
              },
              {
                tag: 'meta',
                attrs: { property: 'og:url', content: `${rawAppUrl}/` },
                injectTo: 'head',
              },
            ],
          };
        },
        closeBundle(error?: Error): void {
          if (error) return;
          const rawAppUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
          if (!rawAppUrl || !/^https?:\/\//i.test(rawAppUrl)) {
            return;
          }
          const distHtmlPath = path.resolve(import.meta.dirname, 'dist', 'index.html');
          if (fs.existsSync(distHtmlPath)) {
            const html = fs.readFileSync(distHtmlPath, 'utf8');
            const updated = html.replace(
              /(["'])(\/(?:src\/assets\/images|assets)\/shifapos_share_card_[^"']+\.jpg)\1/g,
              (_match, quote, relPath) => `${quote}${rawAppUrl}${relPath}${quote}`
            );
            if (updated !== html) {
              fs.writeFileSync(distHtmlPath, updated, 'utf8');
            }
          }

          const distSitemapPath = path.resolve(import.meta.dirname, 'dist', 'sitemap.xml');
          if (fs.existsSync(distSitemapPath)) {
            const sitemap = fs.readFileSync(distSitemapPath, 'utf8');
            const updatedSitemap = sitemap
              .replace('<loc>/</loc>', `<loc>${rawAppUrl}/</loc>`)
              .replace('<loc>/pricing</loc>', `<loc>${rawAppUrl}/pricing</loc>`);
            if (updatedSitemap !== sitemap) {
              fs.writeFileSync(distSitemapPath, updatedSitemap, 'utf8');
            }
          }

          const distRobotsPath = path.resolve(import.meta.dirname, 'dist', 'robots.txt');
          if (fs.existsSync(distRobotsPath)) {
            const robots = fs.readFileSync(distRobotsPath, 'utf8');
            const updatedRobots = robots.replace(
              'Sitemap: /sitemap.xml',
              `Sitemap: ${rawAppUrl}/sitemap.xml`
            );
            if (updatedRobots !== robots) {
              fs.writeFileSync(distRobotsPath, updatedRobots, 'utf8');
            }
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
