import type { Job, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/db";

/**
 * A small job queue kept in Postgres. A job is written in the same transaction as the
 * change that needs it, so the two can never disagree. Jobs run right after the request
 * that created them and again from the cron route, which also picks up retries.
 */

export type JobHandler = (payload: Record<string, unknown>) => Promise<void>;
export type JobHandlers = Record<string, JobHandler>;

/** Anything that can insert a job: the plain client, a clinic-scoped one, or a transaction. */
type JobWriter = { job: { create: (args: { data: Prisma.JobCreateInput }) => Promise<unknown> } };

/** Payloads hold record IDs only, never patient names or phone numbers. */
export async function enqueue(db: JobWriter, type: string, payload: Record<string, string>, runAt?: Date) {
  await db.job.create({ data: { type, payload, runAt } });
}

/** A job that has been "running" this long belongs to a process that died. */
const STALE_AFTER_MINUTES = 10;

/** Waits 1, 2, 4, 8... minutes between attempts. */
function retryDelayMs(attempts: number): number {
  return 2 ** (attempts - 1) * 60_000;
}

/**
 * Claims due jobs and runs them. Safe to call from several places at once: each job is
 * claimed by exactly one caller (`FOR UPDATE SKIP LOCKED`).
 *
 * A job that fails is retried with a growing delay. After `maxAttempts` it is marked
 * FAILED and `onGiveUp` is called so the failure can be surfaced to the team.
 */
export async function runDueJobs(options: {
  handlers: JobHandlers;
  limit?: number;
  /** Restricts the run to these job types. Tests use it to leave other jobs alone. */
  types?: string[];
  onGiveUp?: (job: Job) => Promise<void>;
}): Promise<{ done: number; retried: number; failed: number }> {
  const types = options.types ?? Object.keys(options.handlers);
  if (types.length === 0) return { done: 0, retried: 0, failed: 0 };

  const jobs = await prisma.$queryRaw<Job[]>`
    UPDATE "Job"
    SET "status" = 'RUNNING', "lockedAt" = now(), "attempts" = "attempts" + 1, "updatedAt" = now()
    WHERE "id" IN (
      SELECT "id" FROM "Job"
      WHERE "type" = ANY(${types})
        AND "runAt" <= now()
        AND (
          "status" = 'PENDING'
          OR ("status" = 'RUNNING' AND "lockedAt" < now() - make_interval(mins => ${STALE_AFTER_MINUTES}))
        )
      ORDER BY "runAt"
      LIMIT ${options.limit ?? 20}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING *`;

  const result = { done: 0, retried: 0, failed: 0 };
  for (const job of jobs) {
    try {
      const handler = options.handlers[job.type];
      if (!handler) throw new Error(`No handler for job type "${job.type}"`);
      await handler(job.payload as Record<string, unknown>);
      await prisma.job.update({ where: { id: job.id }, data: { status: "DONE", lockedAt: null, lastError: null } });
      result.done++;
    } catch (error) {
      const lastError = (error instanceof Error ? `${error.name}: ${error.message}` : String(error)).slice(0, 500);
      const givingUp = job.attempts >= job.maxAttempts;
      const updated = await prisma.job.update({
        where: { id: job.id },
        data: givingUp
          ? { status: "FAILED", lockedAt: null, lastError }
          : { status: "PENDING", lockedAt: null, lastError, runAt: new Date(Date.now() + retryDelayMs(job.attempts)) },
      });
      console.error(`[jobs] ${job.type} ${job.id} failed (attempt ${job.attempts} of ${job.maxAttempts})`);
      if (givingUp) {
        result.failed++;
        await options.onGiveUp?.(updated);
      } else {
        result.retried++;
      }
    }
  }
  return result;
}
