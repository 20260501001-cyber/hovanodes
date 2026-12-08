import { Queue, Worker } from "bullmq";
import IORedis from "ioredis";

// Arka plan işleri: kurulum, askıya alma, silme, hareketsizlik kontrolü.
// Gerçek iş mantığı Aşama 4 ve 6'da eklenecek.
const connection = new IORedis(process.env.REDIS_URL!, { maxRetriesPerRequest: null });

export const QUEUE = "hova-jobs";
const queue = new Queue(QUEUE, { connection });

async function main() {
  // Her saat başı ödeme gecikmesi ve hareketsizlik taraması
  await queue.upsertJobScheduler("billing-sweep", { pattern: "0 * * * *" }, { name: "billing-sweep" });
  await queue.upsertJobScheduler("inactivity-sweep", { pattern: "30 * * * *" }, { name: "inactivity-sweep" });

  new Worker(
    QUEUE,
    async (job) => {
      console.log(`[worker] ${job.name}`, job.data);
    },
    { connection },
  );
  console.log("[worker] çalışıyor");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
