// --- ArcNotesAi Meeting Agent -------------------------------
// Polls the JoinJob table for jobs scheduled in the past, hands each one to
// the JoinJobRunner. One Playwright browser per active job.

import { prisma } from '@arcnotesai/db';
import { runJoinJob } from './join-job-runner';

const POLL_INTERVAL_MS = parseInt(process.env.AGENT_POLL_INTERVAL_MS || '15000', 10);
const MAX_CONCURRENT = parseInt(process.env.AGENT_MAX_CONCURRENT || '2', 10);

let shuttingDown = false;
let pollingTimer: NodeJS.Timeout | null = null;
const inFlight = new Set<string>();

async function pollOnce() {
  if (shuttingDown) return;
  if (inFlight.size >= MAX_CONCURRENT) return;

  try {
    const jobs = await prisma.joinJob.findMany({
      where: {
        status: 'scheduled',
        scheduledFor: { lte: new Date() },
      },
      orderBy: { scheduledFor: 'asc' },
      take: MAX_CONCURRENT - inFlight.size,
    });

    for (const job of jobs) {
      if (inFlight.has(job.id)) continue;
      inFlight.add(job.id);

      // Optimistic claim
      const claimed = await prisma.joinJob.updateMany({
        where: { id: job.id, status: 'scheduled' },
        data: { status: 'launching' },
      });

      if (claimed.count !== 1) {
        // Another agent claimed it
        inFlight.delete(job.id);
        continue;
      }

      // Run async - runJoinJob handles all state updates after this point
      runJoinJob(job.id)
        .catch((err) => console.error(`[agent] job ${job.id} crashed:`, err?.message))
        .finally(() => inFlight.delete(job.id));
    }
  } catch (err: any) {
    console.error('[agent] poll error:', err?.message);
  }
}

async function main() {
  console.log(`[agent] ArcNotesAi agent started (poll=${POLL_INTERVAL_MS}ms, concurrency=${MAX_CONCURRENT})`);

  const tick = async () => {
    await pollOnce();
    if (!shuttingDown) {
      pollingTimer = setTimeout(tick, POLL_INTERVAL_MS);
    }
  };
  tick();
}

function shutdown() {
  console.log('[agent] shutting down...');
  shuttingDown = true;
  if (pollingTimer) clearTimeout(pollingTimer);
  // Wait briefly for in-flight jobs (Playwright cleanup happens inside runJoinJob's finally)
  setTimeout(() => {
    prisma.$disconnect().finally(() => process.exit(0));
  }, 5_000);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

main().catch((err) => {
  console.error('[agent] fatal:', err);
  process.exit(1);
});
