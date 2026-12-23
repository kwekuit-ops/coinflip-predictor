import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Dev-only middleware so Vercel serverless `/api/penalty-*` endpoints
 * work directly on `npm run dev` (localhost) without changing production builds.
 */
function localPenaltyApiPlugin() {
  return {
    name: 'local-penalty-api',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      for (const [k, v] of Object.entries(env)) {
        if (process.env[k] === undefined) process.env[k] = v;
      }

      server.middlewares.use(async (req, res, next) => {
        const urlPath = (req.url || '').split('?')[0];
        if (!urlPath.startsWith('/api/penalty-')) return next();

        const routeMap = {
          '/api/penalty-analyze': './api/penalty-analyze.js',
          '/api/penalty-history': './api/penalty-history.js',
          '/api/penalty-admin': './api/penalty-admin.js',
        };
        const modulePath = routeMap[urlPath];
        if (!modulePath) return next();

        try {
          // Read JSON body for POST requests
          let rawBody = '';
          if (req.method === 'POST') {
            await new Promise((resolve, reject) => {
              req.on('data', (chunk) => {
                rawBody += chunk;
              });
              req.on('end', resolve);
              req.on('error', reject);
            });
            try {
              req.body = rawBody ? JSON.parse(rawBody) : {};
            } catch {
              req.body = {};
            }
          }

          // Express/Vercel-compatible response helpers
          res.status = (code) => {
            res.statusCode = code;
            return res;
          };
          res.json = (obj) => {
            if (!res.getHeader('Content-Type')) {
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
            }
            res.end(JSON.stringify(obj));
            return res;
          };

          const absUrl = pathToFileURL(path.resolve(process.cwd(), modulePath)).href;
          const mod = await import(`${absUrl}?t=${Date.now()}`);
          await mod.default(req, res);
        } catch (err) {
          console.error('[local-penalty-api]', err);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: err.message || 'Local API error' }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    localPenaltyApiPlugin(),
  ],
  build: {
    chunkSizeWarningLimit: 1600,
  },
});
