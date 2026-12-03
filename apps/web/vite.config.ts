import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const apiPort = process.env.API_PORT ?? '4000';
// La web lee el mismo `.env` de la raíz que la API. Vite solo expone al navegador las
// variables que empiezan con VITE_ (nunca los secretos de la API).
const envDir = resolve(import.meta.dirname, '../..');

export default defineConfig(({ mode }) => {
  // El límite de subida es uno solo para la API y la web: se toma de MAX_UPLOAD_MB.
  const maxUploadMb = loadEnv(mode, envDir, '').MAX_UPLOAD_MB ?? '15';
  return {
    envDir,
    define: { 'import.meta.env.VITE_MAX_UPLOAD_MB': JSON.stringify(maxUploadMb) },
    plugins: [react(), tailwindcss()],
    // Source maps "ocultos": se generan pero el JS no los enlaza. No se publican: la imagen de
    // Docker los pasa a la API, que los usa para mostrar los errores con el código original.
    build: { sourcemap: 'hidden' },
    server: {
      port: 5173,
      strictPort: true,
      // En desarrollo, /api se redirige a Express: la web y la API comparten origen,
      // así la cookie de sesión (etapa 2) funciona con SameSite estricto.
      proxy: {
        '/api': { target: `http://localhost:${apiPort}`, changeOrigin: false },
      },
    },
  };
});
