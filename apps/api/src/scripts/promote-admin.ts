/**
 * Convierte un usuario existente en ADMIN. No hay endpoint para esto a propósito:
 * solo quien tiene acceso al servidor y a la base puede crear administradores.
 *
 * Uso: pnpm --filter @app/api admin:promote usuario@ejemplo.com
 */
import { emailSchema } from '@app/shared';
import { z } from 'zod';
import { createPrismaClient } from '../lib/prisma.js';

async function main(): Promise<void> {
  const databaseUrl = z.string().min(1).parse(process.env.DATABASE_URL);
  const parsedEmail = emailSchema.safeParse(process.argv[2]);
  if (!parsedEmail.success) {
    console.error('Uso: pnpm --filter @app/api admin:promote usuario@ejemplo.com');
    process.exitCode = 1;
    return;
  }

  const prisma = createPrismaClient(databaseUrl);
  try {
    const { count } = await prisma.user.updateMany({
      where: { email: parsedEmail.data },
      data: { role: 'ADMIN' },
    });
    if (count === 0) {
      console.error(`No existe un usuario con el email ${parsedEmail.data}`);
      process.exitCode = 1;
      return;
    }
    console.log(`${parsedEmail.data} ahora es ADMIN.`);
  } finally {
    await prisma.$disconnect();
  }
}

await main();
