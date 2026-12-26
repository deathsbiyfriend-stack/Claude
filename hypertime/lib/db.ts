import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set. Copy .env.example to .env first.");
  // Connections are kept for ten minutes instead of ten seconds, so the first page after a lull does not wait for a new one.
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, idleTimeoutMillis: 10 * 60_000, keepAlive: true }) });
}

export const db = globalForPrisma.prisma ?? createClient();
// One client per process. The custom server and the Next.js bundles share it through globalThis.
globalForPrisma.prisma = db;

export type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];
