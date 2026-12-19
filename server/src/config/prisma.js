import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.__eventlyPrisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__eventlyPrisma = prisma;
}

const TRANSIENT_CODES = new Set(["P1001", "P1002", "P1008", "P1017"]);

export function isTransientDbError(error) {
  if (!error) return false;
  if (TRANSIENT_CODES.has(error.code)) return true;
  const msg = String(error.message || "");
  return /ECONNRESET|ETIMEDOUT|Server has closed the connection|Can't reach database server/i.test(msg);
}

/**
 * Executes a read-only Prisma query, reconnecting once if PostgreSQL closed an idle socket.
 * Never used for write/mutation transactions.
 */
export async function withReadReconnect(fn) {
  try {
    return await fn();
  } catch (error) {
    if (!isTransientDbError(error)) {
      throw error;
    }
    await prisma.$connect();
    return fn();
  }
}
