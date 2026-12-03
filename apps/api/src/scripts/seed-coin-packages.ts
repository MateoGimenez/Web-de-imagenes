/**
 * Carga paquetes de coins de EJEMPLO para probar en desarrollo.
 * Los paquetes y precios reales los define el cliente (PENDIENTE); el admin los
 * va a poder gestionar en la etapa 7. Si ya hay paquetes, no hace nada.
 *
 * Uso: pnpm --filter @app/api packages:seed
 */
import { z } from 'zod';
import { createPrismaClient } from '../lib/prisma.js';

const EXAMPLE_PACKAGES = [
  { name: 'Paquete chico', coins: 100, priceCents: 100_000, sortOrder: 1 },
  { name: 'Paquete mediano', coins: 500, priceCents: 450_000, sortOrder: 2 },
  { name: 'Paquete grande', coins: 1200, priceCents: 1_000_000, sortOrder: 3 },
];

async function main(): Promise<void> {
  const databaseUrl = z.string().min(1).parse(process.env.DATABASE_URL);
  const prisma = createPrismaClient(databaseUrl);
  try {
    if ((await prisma.coinPackage.count()) > 0) {
      console.log('Ya hay paquetes de coins cargados: no se cambió nada.');
      return;
    }
    await prisma.coinPackage.createMany({
      data: EXAMPLE_PACKAGES.map((pack) => ({ ...pack, currency: 'ARS' })),
    });
    console.log(`Se cargaron ${String(EXAMPLE_PACKAGES.length)} paquetes de ejemplo (en ARS).`);
  } finally {
    await prisma.$disconnect();
  }
}

await main();
