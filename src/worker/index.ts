import { Worker } from "bullmq";
import { runJob } from "@/lib/jobs";
import { QUEUE, queue, redis, workerHeartbeat, type JobData, type JobName } from "@/lib/queue";

// Arka plan işleri: kurulum, askıya alma, silme, ödeme ve hareketsizlik taramaları.
async function main() {
  await queue().upsertJobScheduler("billing-sweep", { pattern: "0 * * * *" }, { name: "billing-sweep" });
  await queue().upsertJobScheduler("inactivity-sweep", { pattern: "*/30 * * * *" }, { name: "inactivity-sweep" });
  await queue().upsertJobScheduler("status-sweep", { pattern: "*/5 * * * *" }, { name: "status-sweep" });
  await queue().upsertJobScheduler("abuse-sweep", { pattern: "*/5 * * * *" }, { name: "abuse-sweep" });
  await queue().upsertJobScheduler("abuse-scan", { pattern: "15 * * * *" }, { name: "abuse-scan" });
  await queue().upsertJobScheduler("pending-sweep", { pattern: "*/5 * * * *" }, { name: "pending-sweep" });
  await queue().upsertJobScheduler("placement-sweep", { pattern: "*/10 * * * *" }, { name: "placement-sweep" });

  const worker = new Worker<JobData>(
    QUEUE,
    async (job) => {
      console.log(`[worker] ${job.name}`, job.data);
      await runJob(job.name as JobName, job.data);
    },
    { connection: redis(), concurrency: 3 },
  );
  worker.on("failed", (job, err) => console.error(`[worker] ${job?.name} hata:`, err.message));
  worker.on("error", (err) => console.error("[worker] bağlantı hatası:", err.message));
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
