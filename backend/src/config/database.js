// Single shared Prisma client using the PostgreSQL driver adapter (Prisma 7).
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { env } from './environment.js';

let prisma;

export function getPrisma() {
  if (!prisma) {
    const adapter = new PrismaPg({ connectionString: env.databaseUrl });
    prisma = new PrismaClient({ adapter });
  }
  return prisma;
}

export async function checkDatabase() {
  try {
    await getPrisma().$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

export async function disconnectDatabase() {
  if (prisma) {
    await prisma.$disconnect();
    prisma = undefined;
  }
}
