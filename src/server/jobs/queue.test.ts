import { afterAll, describe, expect, it, vi } from "vitest";

import { prisma } from "@/server/db";
import { enqueue, runDueJobs } from "@/server/jobs/queue";

// Each test uses its own job type, so runs never touch real jobs in the database.
const types: string[] = [];
function newType() {
  const type = `test.${crypto.randomUUID()}`;
  types.push(type);
  return type;
}

afterAll(async () => {
  await prisma.job.deleteMany({ where: { type: { in: types } } });
});

describe("job queue", () => {
  it("runs a due job once and marks it done", async () => {
    const type = newType();
    const handler = vi.fn(async () => undefined);
    await enqueue(prisma, type, { recordId: "abc" });

    expect(await runDueJobs({ handlers: { [type]: handler } })).toEqual({ done: 1, retried: 0, failed: 0 });
    expect(handler).toHaveBeenCalledWith({ recordId: "abc" });
    expect(await runDueJobs({ handlers: { [type]: handler } })).toEqual({ done: 0, retried: 0, failed: 0 });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("does not run a job before it is due", async () => {
    const type = newType();
    const handler = vi.fn(async () => undefined);
    await enqueue(prisma, type, { recordId: "later" }, new Date(Date.now() + 60_000));

    await runDueJobs({ handlers: { [type]: handler } });
    expect(handler).not.toHaveBeenCalled();
  });

  it("retries a failed job later, with the error recorded", async () => {
    const type = newType();
    await enqueue(prisma, type, { recordId: "flaky" });
    const failing = async () => {
      throw new Error("provider is down");
    };

    expect(await runDueJobs({ handlers: { [type]: failing } })).toEqual({ done: 0, retried: 1, failed: 0 });
    const job = await prisma.job.findFirstOrThrow({ where: { type } });
    expect(job.status).toBe("PENDING");
    expect(job.attempts).toBe(1);
    expect(job.lastError).toContain("provider is down");
    expect(job.runAt.getTime()).toBeGreaterThan(Date.now());

    // Once it is due again and the provider is back, it succeeds.
    await prisma.job.update({ where: { id: job.id }, data: { runAt: new Date() } });
    expect(await runDueJobs({ handlers: { [type]: async () => undefined } })).toEqual({
      done: 1,
      retried: 0,
      failed: 0,
    });
    expect((await prisma.job.findUniqueOrThrow({ where: { id: job.id } })).status).toBe("DONE");
  });

  it("gives up after the last attempt and reports it", async () => {
    const type = newType();
    await prisma.job.create({ data: { type, payload: { recordId: "doomed" }, maxAttempts: 1 } });
    const onGiveUp = vi.fn(async () => undefined);
    const failing = async () => {
      throw new Error("still down");
    };

    expect(await runDueJobs({ handlers: { [type]: failing }, onGiveUp })).toEqual({ done: 0, retried: 0, failed: 1 });
    expect((await prisma.job.findFirstOrThrow({ where: { type } })).status).toBe("FAILED");
    expect(onGiveUp).toHaveBeenCalledTimes(1);
  });

  it("lets only one of two simultaneous runners take a job", async () => {
    const type = newType();
    const handler = vi.fn(async () => undefined);
    await enqueue(prisma, type, { recordId: "contested" });

    await Promise.all([runDueJobs({ handlers: { [type]: handler } }), runDueJobs({ handlers: { [type]: handler } })]);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
