import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * The unscoped client. Use it only for tables that are not clinic-owned (clinics, users,
 * jobs, webhook events, audit log) and for deliberate cross-clinic reads.
 * Clinic-owned tables go through `forClinic()` in `clinic-scope.ts`.
 */
export const prisma =
  globalForPrisma.prisma ?? new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

// Reuse one client across hot reloads in development.
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
