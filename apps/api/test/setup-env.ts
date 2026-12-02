// Carga el `.env` de la raíz en cada worker de Vitest (para TEST_DATABASE_URL).
import { config } from 'dotenv';

config({ path: '../../.env', quiet: true });
