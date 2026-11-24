import type { TaskSource } from "@/generated/prisma/client";
import type { ClinicDb } from "@/server/clinic-scope";

/**
 * Creates a follow-up task that came out of a phone call. At most one task per call and
 * reason, so a repeated webhook or tool call does not pile up duplicates.
 */
export async function createCallTask(
  db: ClinicDb,
  input: {
    clinicId: string;
    callId: string;
    customerId?: string | null;
    source: TaskSource;
    title: string;
    description?: string;
    urgent?: boolean;
  },
): Promise<void> {
  if (await db.task.count({ where: { callId: input.callId, source: input.source } })) return;
  await db.task.create({
    data: {
      clinicId: input.clinicId,
      callId: input.callId,
      customerId: input.customerId,
      source: input.source,
      title: input.title,
      description: input.description,
      urgent: input.urgent ?? false,
    },
  });
}
