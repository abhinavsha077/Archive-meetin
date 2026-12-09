// --- ArcNotesAi Worker --------------------------------------
// Async job processor.
// Polls the database for `meetings.status === 'processing'` that lack a summary,
// runs the summarizer + action-item extractor, persists the results, and asks
// the API to broadcast `summary.updated` over WebSocket.
//
// Optional: when REDIS_URL is set, jobs can also be enqueued via BullMQ instead
// of (or in addition to) polling. This file ships with the polling implementation
// so it works out-of-the-box; BullMQ wiring is provided in `./bullmq-mode.ts`.

import { prisma } from '@arcnotesai/db';
import { LocalExtractiveSummarizer } from '@arcnotesai/ai-pipeline';

const POLL_INTERVAL_MS = parseInt(process.env.WORKER_POLL_INTERVAL_MS || '5000', 10);
const API_URL = process.env.API_URL || 'http://localhost:4000';
const WORKER_TOKEN = process.env.WORKER_API_TOKEN || '';

const summarizer = new LocalExtractiveSummarizer();

let shuttingDown = false;
let pollingTimer: NodeJS.Timeout | null = null;

async function processMeeting(meetingId: string): Promise<void> {
  const segments = await prisma.transcriptSegment.findMany({
    where: { meetingId },
    orderBy: { startMs: 'asc' },
  });

  if (segments.length === 0) {
    console.log(`[worker] meeting ${meetingId}: no segments, skipping`);
    await prisma.meeting.update({
      where: { id: meetingId },
      data: { status: 'completed', summaryStatus: 'failed' },
    });
    await broadcast(meetingId, 'meeting.status', {
      meetingId,
      status: 'completed',
      summaryStatus: 'failed',
      reason: 'no_transcript_segments',
    });
    return;
  }

  console.log(`[worker] meeting ${meetingId}: summarizing ${segments.length} segments`);

  await prisma.meeting.update({
    where: { id: meetingId },
    data: { summaryStatus: 'generating' },
  });

  // 1. Generate summary
  const summaryResult = await summarizer.summarize(
    segments.map((s) => ({ speakerLabel: s.speakerLabel, englishText: s.englishText, startMs: s.startMs })),
  );

  const summary = await prisma.meetingSummary.create({
    data: {
      meetingId,
      abstractText: summaryResult.abstractText,
      keyTakeaways: summaryResult.keyTakeaways,
      decisions: summaryResult.decisions,
      blockers: summaryResult.blockers,
      nextSteps: summaryResult.nextSteps,
    },
  });

  // 2. Extract action items
  const actionItems = await summarizer.extractActionItems(
    segments.map((s) => ({ speakerLabel: s.speakerLabel, englishText: s.englishText, startMs: s.startMs, id: s.id })),
  );

  for (const item of actionItems) {
    await prisma.actionItem.create({
      data: {
        meetingId,
        title: item.title,
        ownerName: item.ownerName,
        confidence: item.confidence,
        sourceSegmentIds: item.sourceSegmentIds,
      },
    });
  }

  await prisma.meeting.update({
    where: { id: meetingId },
    data: { status: 'completed', summaryStatus: 'completed' },
  });

  // 3. Notify API to broadcast WebSocket event (best-effort)
  await broadcast(meetingId, 'meeting.status', {
    meetingId,
    status: 'completed',
    summaryStatus: 'completed',
  });
  await broadcast(meetingId, 'summary.updated', summary);

  console.log(`[worker] meeting ${meetingId}: done (${actionItems.length} action items)`);
}

async function broadcast(meetingId: string, event: string, data: unknown): Promise<void> {
  if (WORKER_TOKEN) {
    await fetch(`${API_URL}/internal/broadcast`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-worker-token': WORKER_TOKEN,
      },
      body: JSON.stringify({
        meetingId,
        event,
        data,
      }),
    }).catch((err: any) => console.error('[worker] broadcast failed:', err?.message));
  }
}

async function pollOnce(): Promise<void> {
  if (shuttingDown) return;

  try {
    const pending = await prisma.meeting.findMany({
      where: {
        status: 'processing',
        summaryStatus: { in: ['pending', 'failed'] },
      },
      select: { id: true },
      take: 5,
    });

    if (pending.length === 0) return;

    for (const m of pending) {
      try {
        await processMeeting(m.id);
      } catch (err: any) {
        console.error(`[worker] meeting ${m.id} failed:`, err?.message);
        await prisma.meeting.update({
          where: { id: m.id },
          data: { summaryStatus: 'failed' },
        }).catch(() => {});
      }
    }
  } catch (err: any) {
    console.error('[worker] poll error:', err?.message);
  }
}

async function main() {
  console.log(`[worker] ArcNotesAi worker started (polling every ${POLL_INTERVAL_MS}ms)`);
  if (process.env.REDIS_URL) {
    console.log('[worker] REDIS_URL detected - BullMQ mode available via ./bullmq-mode.ts');
  }

  const tick = async () => {
    await pollOnce();
    if (!shuttingDown) {
      pollingTimer = setTimeout(tick, POLL_INTERVAL_MS);
    }
  };
  tick();
}

function shutdown() {
  console.log('[worker] shutting down...');
  shuttingDown = true;
  if (pollingTimer) clearTimeout(pollingTimer);
  prisma.$disconnect().finally(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

main().catch((err) => {
  console.error('[worker] fatal:', err);
  process.exit(1);
});
