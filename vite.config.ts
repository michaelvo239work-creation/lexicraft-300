import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-ignore - plain JS module, shared by dev server and `vite preview`
import { createApiMiddleware } from './server/api.mjs';

function apiPlugin(env: Record<string, string>): Plugin {
  const middleware = createApiMiddleware(env);
  return {
    name: 'lexicraft-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig(({ mode }) => {
  // Loads .env / .env.local plus process env. Keys never reach the browser bundle
  // because we only hand them to the server middleware (no VITE_ prefix).
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), apiPlugin(env)],
    server: { port: 5173 },
  };
});
