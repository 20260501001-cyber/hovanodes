import { Queue } from "bullmq";
import IORedis from "ioredis";

export const QUEUE = "hova-jobs";
/** Periyodik taramalar ayrı kuyrukta: yavaş bir tarama kurulum işlerini bekletmesin. */
export const SWEEP_QUEUE = "hova-sweeps";

export type JobName = "provision" | "suspend" | "unsuspend" | "terminate" | "billing-sweep" | "inactivity-sweep" | "status-sweep" | "abuse-sweep" | "abuse-scan" | "eula" | "pending-sweep" | "placement-sweep";
export type JobData = { serviceId?: string; reason?: string; actorId?: string | null };

export const SWEEPS = ["billing-sweep", "inactivity-sweep", "status-sweep", "abuse-sweep", "abuse-scan", "pending-sweep", "placement-sweep"] as const satisfies readonly JobName[];
const isSweep = (n: JobName) => (SWEEPS as readonly string[]).includes(n);

const g = globalThis as unknown as { hovaQueue?: Queue; hovaSweepQueue?: Queue; hovaRedis?: IORedis };

export function redis() {
  g.hovaRedis ??= new IORedis(process.env.REDIS_URL!, { maxRetriesPerRequest: null });
  return g.hovaRedis;
}

export function queue() {
  g.hovaQueue ??= new Queue(QUEUE, { connection: redis() });
  return g.hovaQueue;
}

export function sweepQueue() {
  g.hovaSweepQueue ??= new Queue(SWEEP_QUEUE, { connection: redis() });
  return g.hovaSweepQueue;
}

export async function enqueue(name: JobName, data: JobData = {}, opts: { delay?: number; attempts?: number } = {}) {
  await (isSweep(name) ? sweepQueue() : queue()).add(name, data, {
    attempts: opts.attempts ?? (isSweep(name) ? 1 : 3),
    delay: opts.delay,
    backoff: { type: "exponential", delay: 30_000 },
    removeOnComplete: 500,
    removeOnFail: 1000,
  });
}

/* ---------- Worker sağlık durumu ---------- */

const HEARTBEAT_KEY = "hova:worker:heartbeat";

/** Worker her 30 sn'de bir yazar; 2 dk içinde yazılmazsa worker kapalı sayılır. */
export async function workerHeartbeat() {
  await redis().set(HEARTBEAT_KEY, String(Date.now()), "EX", 120);
}

const withTimeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("Redis yanıt vermedi")), ms))]);

export type WorkerStatus =
  | { ok: true; lastSeen: Date; waiting: number; failed: number }
  | { ok: false; reason: string; waiting: number | null };

/** Admin panelinde gösterilir: worker çalışıyor mu, kuyrukta kaç iş bekliyor. */
export async function workerStatus(): Promise<WorkerStatus> {
  try {
    const [beat, counts] = await withTimeout(
      Promise.all([redis().get(HEARTBEAT_KEY), queue().getJobCounts("waiting", "prioritized", "failed")]),
      2000,
    );
    const waiting = (counts.waiting ?? 0) + (counts.prioritized ?? 0); // delayed: zamanlanmış taramalar, sayılmaz
    if (!beat) return { ok: false, reason: "Arka plan işçisi (worker) çalışmıyor.", waiting };
    return { ok: true, lastSeen: new Date(Number(beat)), waiting, failed: counts.failed ?? 0 };
  } catch (e) {
    return { ok: false, reason: `Kuyruğa (Redis) bağlanılamadı: ${e instanceof Error ? e.message : e}`, waiting: null };
  }
}

/** Bu hizmet için kuyrukta bekleyen/çalışan bir kurulum işi var mı? */
export async function provisionQueued(): Promise<Set<string>> {
  const jobs = await queue().getJobs(["waiting", "delayed", "active", "prioritized"], 0, 1000);
  return new Set(jobs.filter((j) => j?.name === "provision" && j.data?.serviceId).map((j) => j.data.serviceId!));
}
