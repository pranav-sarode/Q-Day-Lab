import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * iPhones open AR models (.usdz) in Quick Look only when they arrive as model/vnd.usdz+zip. Vite's local servers
 * don't know that type, so this sets it for vite and vite preview; on Cloudflare, public/_headers does the same.
 */
function arModelTypes(): Plugin {
  const setType = (req: { url?: string }, res: { setHeader(name: string, value: string): void }, next: () => void) => {
    if (req.url?.split('?')[0]?.endsWith('.usdz')) res.setHeader('Content-Type', 'model/vnd.usdz+zip');
    next();
  };
  return {
    name: 'ar-model-types',
    configureServer(server) {
      server.middlewares.use(setType);
    },
    configurePreviewServer(server) {
      server.middlewares.use(setType);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), arModelTypes()],
});