/**
 * Prisma client for the server. Prisma 7 requires a driver adapter; this project uses PostgreSQL.
 *
 * DATABASE_URL must be set outside development. The fallback matches docker-compose.yml
 * (host port 5433, so it does not collide with other local PostgreSQL containers).
 */
import { PrismaClient } from '../../generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

export const DEFAULT_DATABASE_URL =
  'postgresql://cyberkiwi:cyberkiwi@localhost:5433/cyberkiwi?schema=public';

export function databaseUrl(): string {
  return process.env.DATABASE_URL || DEFAULT_DATABASE_URL;
}

export function createPrisma(url: string = databaseUrl()): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

let shared: PrismaClient | null = null;

/** Process-wide client for the API and worker. Tests create their own with createPrisma(). */
export function getPrisma(): PrismaClient {
  if (!shared) shared = createPrisma();
  return shared;
}

export async function closePrisma(): Promise<void> {
  if (shared) {
    await shared.$disconnect();
    shared = null;
  }
}

export type { PrismaClient };
