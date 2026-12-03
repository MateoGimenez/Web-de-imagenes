import { defineConfig } from 'tsup';

export default defineConfig({
  // La API y el script de limpieza para un cron externo (node dist/maintenance.js).
  entry: { server: 'src/server.ts', maintenance: 'src/scripts/maintenance.ts' },
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  // El paquete compartido se publica como TypeScript: lo incluimos en el bundle.
  noExternal: ['@app/shared'],
});
