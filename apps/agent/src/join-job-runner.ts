// --- JoinJobRunner ------------------------------------------
// Drives a single JoinJob through its lifecycle using Playwright.
//
// States: scheduled -> launching -> joining -> waiting_for_admit -> joined
//                                                            -> capturing
//                                                            -> completed | failed

import { prisma } from '@arcnotesai/db';
import { isGoogleMeetUrl } from '@arcnotesai/platform-google-meet';

export type JobState =
  | 'scheduled'
  | 'launching'
  | 'joining'
  | 'waiting_for_admit'
  | 'joined'
  | 'capturing'
  | 'completed'
  | 'failed';

const BOT_DISPLAY_NAME = process.env.AGENT_DISPLAY_NAME || 'ArcNotesAi Bot';
const HEADLESS = process.env.AGENT_HEADLESS !== 'false';
const ADMIT_TIMEOUT_MS = parseInt(process.env.AGENT_ADMIT_TIMEOUT_MS || '60000', 10);
const API_URL = process.env.API_URL || 'http://localhost:4000';
const WORKER_TOKEN = process.env.WORKER_API_TOKEN || '';

async function broadcast(meetingId: string, event: string, data: unknown) {
  if (!WORKER_TOKEN) return;
  await fetch(`${API_URL}/internal/broadcast`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-worker-token': WORKER_TOKEN },
    body: JSON.stringify({ meetingId, event, data }),
  }).catch(() => {});
}

async function setState(jobId: string, meetingId: string, status: JobState, errorMessage?: string) {
  const data: any = { status };
  if (status === 'launching') data.startedAt = new Date();
  if (status === 'completed' || status === 'failed') data.completedAt = new Date();
  if (errorMessage) data.errorMessage = errorMessage;

  await prisma.joinJob.update({ where: { id: jobId }, data });

  // Mirror agent state to the meeting's status field for the dashboard
  const meetingStatus =
    status === 'joined' || status === 'capturing' ? 'active'
    : status === 'completed' ? 'completed'
    : status === 'failed' ? 'failed'
    : 'joining';
  await prisma.meeting.update({
    where: { id: meetingId },
    data: { status: meetingStatus },
  }).catch(() => {});

  await broadcast(meetingId, 'meeting.status', { meetingId, status: meetingStatus, agentStatus: status });
}

export async function runJoinJob(jobId: string): Promise<void> {
  const job = await prisma.joinJob.findUnique({
    where: { id: jobId },
    include: { meeting: true },
  });
  if (!job) throw new Error(`JoinJob ${jobId} not found`);

  const meetingUrl = job.meeting.meetingUrl;
  if (!meetingUrl || !isGoogleMeetUrl(meetingUrl)) {
    await setState(jobId, job.meetingId, 'failed', 'Unsupported or missing meeting URL');
    return;
  }

  await setState(jobId, job.meetingId, 'launching');

  // Lazy-load Playwright so the agent still type-checks if it's not installed.
  // The eval keeps TS from resolving the module at compile time.
  let chromium: any;
  try {
    const dynamicImport: (m: string) => Promise<any> = (0, eval)('(m) => import(m)');
    ({ chromium } = await dynamicImport('playwright'));
  } catch (err: any) {
    await setState(jobId, job.meetingId, 'failed', `Playwright not installed: ${err?.message}`);
    return;
  }

  const browser = await chromium.launch({
    headless: HEADLESS,
    args: [
      '--use-fake-ui-for-media-stream',     // auto-accept mic/camera prompts (silent black video, no real device)
      '--use-fake-device-for-media-stream', // gives Chromium a fake camera/mic device so init doesn't hang
      '--disable-blink-features=AutomationControlled',
    ],
  });

  let page: any;
  let context: any;
  try {
    // Anonymous bot: grant microphone, omit camera. Meet still shows pre-join camera off.
    context = await browser.newContext({
      permissions: ['microphone'],
      viewport: { width: 1280, height: 720 },
      // Pretend to be a normal browser
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    });
    page = await context.newPage();

    await setState(jobId, job.meetingId, 'joining');
    await page.goto(meetingUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });

    // Meet's pre-join UI takes several seconds to fully boot up media devices.
    // The "Ask to join" button stays disabled until name is filled AND the
    // camera/mic preview has initialized.
    //
    // NOTE: Meet's exact selectors change frequently. Run with
    // AGENT_HEADLESS=false to debug when these break.

    // 1. Dismiss every pre-join modal Meet might throw at us. We try multiple
    //    matchers because Meet localizes and changes these strings frequently,
    //    and "Continue without camera" can be a text link OR a button.
    const dismissPatterns = [
      /continue without camera/i,
      /continue without microphone/i,
      /^continue$/i,
      /got it/i,
      /no thanks/i,
      /^skip$/i,
    ];
    // Run dismissals twice - Meet sometimes shows two stacked modals
    for (let pass = 0; pass < 2; pass++) {
      for (const pattern of dismissPatterns) {
        // Try as button
        await page.getByRole('button', { name: pattern }).first()
          .click({ timeout: 1500 })
          .catch(() => {});
        // Try as link
        await page.getByRole('link', { name: pattern }).first()
          .click({ timeout: 1500 })
          .catch(() => {});
        // Try as plain text element (for non-semantic spans)
        await page.getByText(pattern).first()
          .click({ timeout: 1500 })
          .catch(() => {});
      }
      // Brief pause between passes
      await page.waitForTimeout(500);
    }

    // 2. Turn off camera + mic on the pre-join screen so Meet doesn't gate the
    //    join button on media device readiness.
    for (const label of [/turn off camera/i, /turn off microphone/i]) {
      await page.getByRole('button', { name: label }).first()
        .click({ timeout: 2_000 })
        .catch(() => {}); // Already off, or button missing - ignore
    }

    // 3. Find and fill the name input (target by attributes, not position -
    //    Meet has multiple text inputs on the page).
    const nameInput = page.locator(
      'input[aria-label*="name" i], input[placeholder*="name" i], input[jsname]'
    ).first();

    let nameFilled = false;
    if (await nameInput.isVisible({ timeout: 10_000 }).catch(() => false)) {
      await nameInput.click({ delay: 50 }).catch(() => {});
      await nameInput.fill(BOT_DISPLAY_NAME);
      nameFilled = true;
    }

    // 3a. Detect Meet's hard-rejection screens early. These pages have no
    //     join button and the bot will never get past them.
    const rejectionText = await page.locator('body').textContent({ timeout: 1000 }).catch(() => '') || '';
    if (/you can.t join this (video call|meeting)/i.test(rejectionText)) {
      throw new Error(
        "Meet refused anonymous join: 'You can't join this video call'. " +
        "This meeting requires a Google account. Anonymous bot join is being phased out by Google."
      );
    }
    if (/check your meeting code/i.test(rejectionText)) {
      throw new Error('Meet says the meeting code is invalid or expired.');
    }

    // 4. Wait until the join button becomes enabled.
    //    Meet keeps it disabled until the name is in AND the media devices have
    //    initialized. Polling is more reliable than Playwright's auto-wait
    //    because Meet's JS toggles the disabled attribute dynamically.
    const ENABLE_TIMEOUT_MS = 30_000;
    const buttonEnabled = await page.waitForFunction(
      (label: string) => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const target = buttons.find((b) => {
          const t = (b.textContent || b.getAttribute('aria-label') || '').toLowerCase();
          return /ask to join|join now/.test(t);
        });
        return Boolean(target && !(target as HTMLButtonElement).disabled);
      },
      'join',
      { timeout: ENABLE_TIMEOUT_MS },
    ).catch(() => null);

    if (!buttonEnabled) {
      const reason = nameFilled
        ? 'Join button stayed disabled for 30s. Meet may need camera/mic init or it changed its UI.'
        : 'Could not find name input on the pre-join page. Meet selectors may have changed.';
      throw new Error(reason);
    }

    const joinBtn = page.getByRole('button', { name: /ask to join|join now/i }).first();
    await joinBtn.click({ timeout: 15_000 });

    await setState(jobId, job.meetingId, 'waiting_for_admit');

    // Wait until we either see in-call UI ("leave call" button) or timeout
    const inCallSelector = page.getByRole('button', { name: /leave call/i });
    try {
      await inCallSelector.waitFor({ state: 'visible', timeout: ADMIT_TIMEOUT_MS });
    } catch (err: any) {
      if (page.isClosed?.()) {
        throw new Error('Browser/context closed before being admitted to the meeting');
      }
      throw new Error(`Not admitted within ${ADMIT_TIMEOUT_MS / 1000}s. The host may have rejected the bot, or the lobby UI changed.`);
    }

    await setState(jobId, job.meetingId, 'joined');

    // Capturing audio inside Playwright is non-trivial - for the MVP we just
    // sit in the meeting until manually stopped or the meeting ends. Real
    // audio capture would inject an MV3-style script via context.addInitScript
    // or use a sidecar process to record system audio.
    await setState(jobId, job.meetingId, 'capturing');

    // Hold the page open and monitor every 10s for meeting end
    await new Promise<void>((resolve) => {
      const interval = setInterval(async () => {
        // If the page or browser is gone, stop polling
        if (page.isClosed?.()) {
          clearInterval(interval);
          resolve();
          return;
        }
        const stillIn = await inCallSelector.isVisible().catch(() => false);
        if (!stillIn) {
          clearInterval(interval);
          resolve();
        }
      }, 10_000);

      // Hard cap: 4 hours
      setTimeout(() => {
        clearInterval(interval);
        resolve();
      }, 4 * 60 * 60 * 1000);
    });

    await setState(jobId, job.meetingId, 'completed');
  } catch (err: any) {
    console.error(`[agent] job ${jobId} failed:`, err?.message);

    // Capture a screenshot so we can see what Meet was actually showing
    if (page && !page.isClosed?.()) {
      try {
        const path = require('path').join(process.cwd(), `agent-failure-${jobId}.png`);
        await page.screenshot({ path, fullPage: false });
        console.error(`[agent] screenshot saved to ${path}`);
      } catch {
        // ignore screenshot errors
      }
    }

    await setState(jobId, job.meetingId, 'failed', err?.message || 'unknown');
  } finally {
    await browser.close().catch(() => {});
  }
}
