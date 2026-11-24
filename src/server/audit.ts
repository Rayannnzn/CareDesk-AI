import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/db";

export type Actor = { type: "user" | "ai" | "system"; id?: string };

/**
 * Records who did what (PRD 6.5). `meta` must not contain patient names, phone numbers
 * or call content: refer to records by ID.
 */
export async function audit(entry: {
  actor: Actor;
  action: string;
  clinicId?: string;
  entityType?: string;
  entityId?: string;
  meta?: Prisma.InputJsonValue;
}) {
  await prisma.auditLog.create({
    data: {
      actorType: entry.actor.type,
      actorId: entry.actor.id,
      action: entry.action,
      clinicId: entry.clinicId,
      entityType: entry.entityType,
      entityId: entry.entityId,
      meta: entry.meta,
    },
  });
}
