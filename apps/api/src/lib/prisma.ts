import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../generated/prisma/client.js';

export type { PrismaClient };

export function createPrismaClient(databaseUrl: string): PrismaClient {
  // Sesión siempre en UTC: las columnas TIMESTAMP sin zona y los `now()` de las consultas crudas
  // (rate limit, mantenimiento) asumen UTC. Con la base en otra zona (p. ej. un Postgres en
  // Windows o uno administrado con hora local) el rate limit dejaba de descontar los pedidos OK.
  const adapter = new PrismaPg({ connectionString: databaseUrl, options: '-c TimeZone=UTC' });
  return new PrismaClient({ adapter });
}

/** Devuelve true si la base responde a una consulta trivial. */
export async function isDatabaseUp(prisma: PrismaClient): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

/** True si el error es una violación de restricción UNIQUE (código P2002 de Prisma). */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** True si el error es una violación de clave foránea (código P2003 de Prisma). */
export function isForeignKeyViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003';
}

/** True si un update/delete no encontró la fila (código P2025 de Prisma). */
export function isRecordNotFound(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025';
}

/** Cliente dentro de una transacción interactiva (`prisma.$transaction(async (tx) => …)`). */
export type Tx = Prisma.TransactionClient;
