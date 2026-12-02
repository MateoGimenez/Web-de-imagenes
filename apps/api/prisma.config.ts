import { config } from 'dotenv';
import { defineConfig, env } from 'prisma/config';

// El `.env` vive en la raíz del monorepo. En producción las variables vienen del entorno.
config({ path: '../../.env', quiet: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
