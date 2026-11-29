import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function embedFrameHeadersPlugin() {
  return {
    name: 'codeatlas-embed-frame-headers',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url || '').split('?')[0];
        const acceptsHtml = (req.headers.accept || '').includes('text/html');
        if (acceptsHtml || pathname.startsWith('/embed/') || pathname === '/embed') {
          if (pathname === '/embed' || pathname.startsWith('/embed/')) {
            res.removeHeader('X-Frame-Options');
            res.setHeader('Content-Security-Policy', 'frame-ancestors *');
          } else {
            res.setHeader('X-Frame-Options', 'DENY');
            res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
          }
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), embedFrameHeadersPlugin()],
});
