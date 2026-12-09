// --- ArcNotesAi Worker - BullMQ mode (optional) -------------
// Activate by installing `bullmq` and setting REDIS_URL, then importing this
// from index.ts. Kept off the default path so the worker runs without Redis.

/* eslint-disable @typescript-eslint/no-unused-vars */

export interface SummaryJob {
  meetingId: string;
}

export async function enqueueSummary(job: SummaryJob): Promise<void> {
  if (!process.env.REDIS_URL) {
    throw new Error('REDIS_URL not set - cannot enqueue (use polling mode instead)');
  }
  // Implementation pending: install `bullmq` and instantiate Queue here.
  // const q = new Queue('summaries', { connection: { url: process.env.REDIS_URL } });
  // await q.add('summarize', job, { attempts: 3, backoff: { type: 'exponential', delay: 5000 } });
  console.log('[worker] (bullmq stub) would enqueue summary for', job.meetingId);
}

export function startWorker(_handler: (job: SummaryJob) => Promise<void>): void {
  if (!process.env.REDIS_URL) return;
  // const w = new Worker('summaries', async (j) => handler(j.data), {
  //   connection: { url: process.env.REDIS_URL },
  //   concurrency: 2,
  // });
}
