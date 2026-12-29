import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

function adminHtmlFallback(): Plugin {
  const rewrite = (req: IncomingMessage, _res: ServerResponse, next: () => void) => {
    const url = req.url ?? '';
    const [pathname, query] = url.split('?');
    const acceptsHtml = !req.headers.accept || req.headers.accept.includes('text/html');
    if ((req.method === 'GET' || req.method === 'HEAD') && acceptsHtml &&
        (pathname === '/admin' || pathname.startsWith('/admin/')) &&
        pathname !== '/admin/index.html' && !/\.[^/]+$/.test(pathname)) {
      req.url = '/admin/index.html' + (query ? '?' + query : '');
    }
    next();
  };
  return {
    name: 'admin-html-fallback',
    configureServer(server) { server.middlewares.use(rewrite); },
    configurePreviewServer(server) { server.middlewares.use(rewrite); },
  };
}

export default defineConfig({
  plugins: [adminHtmlFallback(), react(), tailwindcss()],
  resolve: { alias: { '@': resolve(import.meta.dirname, '.') } },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
  build: {
    rollupOptions: {
      input: {
        user: resolve(import.meta.dirname, 'index.html'),
        admin: resolve(import.meta.dirname, 'admin/index.html'),
      },
    },
  },
});
