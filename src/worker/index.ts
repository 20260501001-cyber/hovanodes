import { Worker } from "bullmq";
import { runJob } from "@/lib/jobs";
import { QUEUE, SWEEP_QUEUE, SWEEPS, queue, redis, sweepQueue, workerHeartbeat, type JobData, type JobName } from "@/lib/queue";

// Arka plan işleri: kurulum, askıya alma, silme, ödeme ve hareketsizlik taramaları.
async function main() {
  const schedules: Record<(typeof SWEEPS)[number], string> = {
    "billing-sweep": "0 * * * *",
    "inactivity-sweep": "*/30 * * * *",
    "status-sweep": "*/5 * * * *",
    "abuse-sweep": "*/5 * * * *",
    "abuse-scan": "15 * * * *",
    "pending-sweep": "*/5 * * * *",
    "placement-sweep": "*/10 * * * *",
  };
  for (const [name, pattern] of Object.entries(schedules)) {
    // Eski sürümde taramalar kurulum kuyruğundaydı: oradan kaldır, ayrı kuyruğa taşı
    await queue().removeJobScheduler(name).catch(() => {});
    await sweepQueue().upsertJobScheduler(name, { pattern }, { name, opts: { removeOnComplete: 100, removeOnFail: 100 } });
  }
  // Eski kuyruğa düşmüş tarama işlerini temizle, kurulum işlerine yol açılsın
  for (const job of await queue().getJobs(["waiting", "delayed", "prioritized"], 0, 5000)) {
    if (job && (SWEEPS as readonly string[]).includes(job.name)) await job.remove().catch(() => {});
  }

  const handle = async (job: { name: string; data: JobData }) => {
    // Eski sürümden kalan tarama işi kurulum kuyruğuna düşerse yine de çalışır
    console.log(`[worker] ${job.name}`, job.data);
    await runJob(job.name as JobName, job.data);
  };
  // Kurulum/askı/silme: taramalardan bağımsız, her zaman boş yer olur
  const worker = new Worker<JobData>(QUEUE, handle, { connection: redis(), concurrency: 5 });
  const sweeper = new Worker<JobData>(SWEEP_QUEUE, handle, { connection: redis(), concurrency: 2 });
  for (const [label, w] of [["worker", worker], ["sweep", sweeper]] as const) {
    w.on("failed", (job, err) => console.error(`[${label}] ${job?.name} hata:`, err.message));
    w.on("error", (err) => console.error(`[${label}] bağlantı hatası:`, err.message));
  }
  // Admin paneli worker'ın çalıştığını bu kayıttan anlar
  const beat = () => workerHeartbeat().catch((e) => console.error("[worker] heartbeat:", e.message));
  await beat();
  setInterval(beat, 30_000);
  console.log("[worker] çalışıyor");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
