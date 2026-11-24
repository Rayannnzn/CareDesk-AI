import { prisma } from "@/server/db";

/** Tables that belong to one clinic. Every query on them is forced to that clinic. */
const CLINIC_MODELS = new Set(["Service", "Customer", "Lead", "Call", "Appointment", "Task", "ToolCall"]);

type Row = Record<string, unknown>;
type Args = { where?: Row; data?: Row | Row[]; create?: Row; update?: Row };

function scopeArgs(model: string, operation: string, args: Args, clinicId: string): Args {
  switch (operation) {
    case "findUnique":
    case "findUniqueOrThrow":
    case "delete":
      return { ...args, where: { ...args.where, clinicId } };
    case "update":
      // `clinicId: undefined` means "leave unchanged", so a row can never be moved to another clinic.
      return { ...args, where: { ...args.where, clinicId }, data: { ...(args.data as Row), clinicId: undefined } };
    case "findFirst":
    case "findFirstOrThrow":
    case "findMany":
    case "count":
    case "aggregate":
    case "groupBy":
    case "deleteMany":
      return { ...args, where: { AND: [args.where ?? {}, { clinicId }] } };
    case "updateMany":
    case "updateManyAndReturn":
      return {
        ...args,
        where: { AND: [args.where ?? {}, { clinicId }] },
        data: { ...(args.data as Row), clinicId: undefined },
      };
    case "create":
      return { ...args, data: { ...(args.data as Row), clinicId } };
    case "createMany":
    case "createManyAndReturn": {
      const rows = Array.isArray(args.data) ? args.data : [args.data as Row];
      return { ...args, data: rows.map((row) => ({ ...row, clinicId })) };
    }
    case "upsert":
      return {
        ...args,
        where: { ...args.where, clinicId },
        create: { ...args.create, clinicId },
        update: { ...args.update, clinicId: undefined },
      };
    default:
      // Fail closed: an operation this helper does not know how to scope is refused.
      throw new Error(`clinic-scope: operation "${operation}" on ${model} is not supported`);
  }
}

/**
 * A database client locked to one clinic. Reads, updates and deletes on clinic-owned
 * tables only ever touch that clinic's rows, and creates always get its `clinicId`,
 * whatever the caller passes. Business code must use this for clinic-owned tables.
 *
 * Nested writes inside one call are not rewritten. Required links are still protected
 * by composite foreign keys in the database.
 */
export function forClinic(clinicId: string) {
  if (!clinicId) throw new Error("clinic-scope: clinicId is required");
  return prisma.$extends({
    name: "clinic-scope",
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          if (!CLINIC_MODELS.has(model)) return query(args);
          return query(scopeArgs(model, operation, args as Args, clinicId) as typeof args);
        },
      },
    },
  });
}

export type ClinicDb = ReturnType<typeof forClinic>;
