import { Queue } from "bullmq";
import IORedis from "ioredis";

export const QUEUE = "hova-jobs";

export type JobName = "provision" | "suspend" | "unsuspend" | "terminate" | "billing-sweep" | "inactivity-sweep" | "status-sweep" | "abuse-sweep" | "abuse-scan" | "eula";
export type JobData = { serviceId?: string; reason?: string; actorId?: string | null };

const g = globalThis as unknown as { hovaQueue?: Queue; hovaRedis?: IORedis };

export function redis() {
  g.hovaRedis ??= new IORedis(process.env.REDIS_URL!, { maxRetriesPerRequest: null });
  return g.hovaRedis;
}

export function queue() {
  g.hovaQueue ??= new Queue(QUEUE, { connection: redis() });
  return g.hovaQueue;
}

export async function enqueue(name: JobName, data: JobData = {}, opts: { delay?: number; attempts?: number } = {}) {
  await queue().add(name, data, {
    attempts: opts.attempts ?? 3,
    delay: opts.delay,
    backoff: { type: "exponential", delay: 30_000 },
    removeOnComplete: 500,
  });
}
