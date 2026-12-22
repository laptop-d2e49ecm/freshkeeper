import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  freshkeeperPrisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.freshkeeperPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.freshkeeperPrisma = prisma;
}
