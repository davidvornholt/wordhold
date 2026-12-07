import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { defineConfig } from 'vite';
import { nitroApiRouting } from './src/shared/development/nitro-api-routing.js';

export default defineConfig({
  // The GitHub OAuth app's callback URL names port 3000. Falling back to
  // another port would serve the app where sign-in silently redirects
  // elsewhere, so refuse to start instead.
  server: { port: 3000, strictPort: true },
  plugins: [
    nitroApiRouting(),
    tanstackStart({
      // The database client cannot run in a browser: node-postgres stops the
      // whole bundle before the page becomes interactive. The build fails when
      // one of these imports survives into the client bundle.
      importProtection: {
        // Workspace sources outside Vite's root have absolute importer paths.
        include: ['src/**', '**/packages/**'],
        client: {
          specifiers: [
            '@wordhold/db/client',
            '@wordhold/db/drizzle',
            /^@effect\/sql-pg(?:\/|$)/u,
            /^pg(?:\/|$)/u,
          ],
        },
      },
    }),
    nitro({
      preset: 'bun',
      // The server sends static files as they are on disk, and Caddy in front
      // of it doesn't compress either. Brotli and gzip copies written at build
      // time cut the JavaScript and CSS a first visit downloads to about a
      // third.
      compressPublicAssets: { brotli: true, gzip: true },
      plugins: ['./src/shared/runtime/exit-on-close.ts'],
    }),
    viteReact(),
    tailwindcss(),
  ],
});
