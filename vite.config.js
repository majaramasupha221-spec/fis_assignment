import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  if (env.MONGODB_URI) process.env.MONGODB_URI = env.MONGODB_URI;
  return { plugins: [react(), { name: 'local-api', configureServer(server) {
    const handler = require('./server/app.cjs');
    server.middlewares.use((req, res, next) => {
      if (req.url.startsWith('/api/')) return handler(req, res);
      next();
    });
  }}] };
});
