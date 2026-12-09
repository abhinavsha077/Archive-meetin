import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { prisma } from '@arcnotesai/db';
import { detectPlatformFromUrl, generateShareToken } from '@arcnotesai/shared';
import { TranscriptsService } from '../transcripts/transcripts.service';
import { MeetingsGateway } from '../realtime/meetings.gateway';

@Injectable()
export class ExtensionLocalService {
  constructor(
    private readonly transcriptsService: TranscriptsService,
    private readonly gateway: MeetingsGateway,
  ) {}

  private assertLocalAccess(token?: string) {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('Local extension capture is disabled in production');
    }

    const expected = process.env.LOCAL_EXTENSION_TOKEN;
    if (!expected) {
      throw new ForbiddenException('LOCAL_EXTENSION_TOKEN is not configured');
    }

    if (!token || token !== expected) {
      throw new UnauthorizedException('Invalid local extension token');
    }
  }

  private async getLocalUser() {
    const email = process.env.LOCAL_DEV_USER_EMAIL || 'local-extension@arcnotesai.dev';
    const user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        name: 'Local Extension User',
      },
    });

    const workspace = await prisma.workspace.findFirst({
      where: { ownerUserId: user.id },
      select: { id: true },
    });

    if (!workspace) {
      await prisma.workspace.create({
        data: {
          name: 'Local Extension Workspace',
          ownerUserId: user.id,
        },
      });
    }

    return user;
  }

  private async assertLocalMeeting(meetingId: string) {
    const user = await this.getLocalUser();
    const meeting = await prisma.meeting.findFirst({
      where: { id: meetingId, createdByUserId: user.id },
      select: { id: true },
    });

    if (!meeting) throw new NotFoundException('Meeting not found');
  }

  async startCapture(token: string | undefined, body: { meetingUrl: string; title?: string; attachToExisting?: boolean }) {
    this.assertLocalAccess(token);

    const platform = detectPlatformFromUrl(body.meetingUrl);
    if (!platform) {
      throw new BadRequestException('Unsupported meeting platform');
    }

    const user = await this.getLocalUser();

    // If requested, try to reuse a recently-pasted meeting for the same URL -
    // but ONLY when it's safe to do so. Otherwise (recurring meetings, stale
    // rows, bot-triggered joins, partially-captured sessions) we create a new
    // meeting so transcripts never get mixed across sessions.
    //
    // Safe-to-reuse criteria (all must be true):
    //   1. status === 'upcoming'  (never started by extension or bot)
    //   2. createdAt within the last 24h
    //   3. zero transcript segments (truly fresh)
    if (body.attachToExisting) {
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

      const existing = await prisma.meeting.findFirst({
        where: {
          createdByUserId: user.id,
          meetingUrl: body.meetingUrl,
          status: 'upcoming',
          createdAt: { gte: oneDayAgo },
          segments: { none: {} },
        },
        orderBy: { createdAt: 'desc' },
      });

      if (existing) {
        const updated = await prisma.meeting.update({
          where: { id: existing.id },
          data: {
            status: 'active',
            recordingStatus: 'capturing',
            actualStartAt: new Date(),
            joinMode: 'extension',
            shareToken: existing.shareToken ?? generateShareToken(),
          },
        });

        this.gateway.broadcastToMeeting(updated.id, 'meeting.status', { meetingId: updated.id, status: 'active' });
        return {
          success: true,
          meetingId: updated.id,
          meeting: updated,
          attached: true,
          recordAudio: this.shouldRecordAudio(),
        };
      }
    }

    const meeting = await prisma.meeting.create({
      data: {
        title: body.title || `Meeting - ${new Date().toLocaleTimeString()}`,
        platform,
        meetingUrl: body.meetingUrl,
        joinMode: 'extension',
        status: 'active',
        recordingStatus: 'capturing',
        actualStartAt: new Date(),
        shareToken: generateShareToken(),
        createdByUserId: user.id,
      },
    });

    this.gateway.broadcastToMeeting(meeting.id, 'meeting.status', { meetingId: meeting.id, status: 'active' });
    return {
      success: true,
      meetingId: meeting.id,
      meeting,
      attached: false,
      recordAudio: this.shouldRecordAudio(),
    };
  }

  /**
   * Audio chunk upload is only useful when there's a real transcriber
   * available server-side (i.e. OPENAI_API_KEY is set). Without it, the
   * extension would just upload audio that nothing consumes - Meet caption
   * scraping is the active transcription path in that case.
   */
  private shouldRecordAudio(): boolean {
    return Boolean(process.env.OPENAI_API_KEY);
  }

  async ingestChunk(
    token: string | undefined,
    meetingId: string,
    body: { audioBase64: string; chunkIndex: number },
  ) {
    this.assertLocalAccess(token);
    await this.assertLocalMeeting(meetingId);
    return this.transcriptsService.ingestLocalChunk(meetingId, body);
  }

  async stopCapture(token: string | undefined, meetingId: string) {
    this.assertLocalAccess(token);
    await this.assertLocalMeeting(meetingId);

    await prisma.meeting.update({
      where: { id: meetingId },
      data: {
        status: 'processing',
        recordingStatus: 'saved',
        actualEndAt: new Date(),
      },
    });

    this.gateway.broadcastToMeeting(meetingId, 'meeting.status', { meetingId, status: 'processing' });
    return { success: true, status: 'processing' };
  }

  async upsertParticipants(
    token: string | undefined,
    meetingId: string,
    participants: { displayName: string; isHost?: boolean; externalParticipantId?: string }[],
  ) {
    this.assertLocalAccess(token);
    await this.assertLocalMeeting(meetingId);

    for (const p of participants) {
      const existing = await prisma.meetingParticipant.findFirst({
        where: { meetingId, displayName: p.displayName },
      });
      if (existing) {
        await prisma.meetingParticipant.update({
          where: { id: existing.id },
          data: {
            isHost: p.isHost ?? existing.isHost,
            externalParticipantId: p.externalParticipantId ?? existing.externalParticipantId,
          },
        });
      } else {
        await prisma.meetingParticipant.create({
          data: {
            meetingId,
            displayName: p.displayName,
            isHost: p.isHost ?? false,
            externalParticipantId: p.externalParticipantId,
            joinTime: new Date(),
          },
        });
      }
    }

    const all = await prisma.meetingParticipant.findMany({ where: { meetingId } });
    this.gateway.broadcastToMeeting(meetingId, 'participants.updated', all);
    return all;
  }

  /**
   * Pin a "highlight" - a marker the user dropped during the meeting via the
   * extension popup. Stored as a transcript segment with the `pinned` tag so
   * it shows up inline with the rest of the transcript.
   */
  async pinHighlight(
    token: string | undefined,
    meetingId: string,
    body: { note?: string; atMs?: number },
  ) {
    this.assertLocalAccess(token);
    await this.assertLocalMeeting(meetingId);

    // If atMs not provided, place it at the position of the last segment + 1ms
    let startMs = body.atMs;
    if (typeof startMs !== 'number') {
      const last = await prisma.transcriptSegment.findFirst({
        where: { meetingId },
        orderBy: { endMs: 'desc' },
        select: { endMs: true },
      });
      startMs = (last?.endMs ?? 0) + 1;
    }

    const note = (body.note || '').trim() || 'Pinned moment';
    const segment = await prisma.transcriptSegment.create({
      data: {
        meetingId,
        speakerLabel: 'Highlight',
        startMs,
        endMs: startMs,
        originalLanguage: 'en',
        originalText: note,
        englishText: note,
        confidence: 1,
        tags: ['pinned'],
      },
    });

    this.gateway.broadcastToMeeting(meetingId, 'transcript.segment', segment);
    return segment;
  }

  /**
   * Ingest a pre-transcribed text segment (e.g. scraped from Meet captions
   * in the content script). Translation runs through the configured translator;
   * if no translator is available, the original text is used as English.
   */
  async ingestTextSegment(
    token: string | undefined,
    meetingId: string,
    body: {
      speakerLabel: string;
      originalText: string;
      originalLanguage?: string;
      startMs?: number;
      endMs?: number;
      tags?: string[];
    },
  ) {
    this.assertLocalAccess(token);
    await this.assertLocalMeeting(meetingId);

    const text = (body.originalText || '').trim();
    if (!text) {
      return { skipped: true, reason: 'empty_text' };
    }

    // Auto-place after the last segment if no timing provided
    let startMs = body.startMs;
    let endMs = body.endMs;
    if (typeof startMs !== 'number') {
      const last = await prisma.transcriptSegment.findFirst({
        where: { meetingId },
        orderBy: { endMs: 'desc' },
        select: { endMs: true },
      });
      startMs = (last?.endMs ?? 0) + 1;
    }
    if (typeof endMs !== 'number') {
      // Estimate ~3 words/sec for spoken English. Roughly bounds the segment.
      const words = text.split(/\s+/).length;
      endMs = startMs + Math.max(2000, Math.round((words / 3) * 1000));
    }

    const originalLanguage = body.originalLanguage || 'auto';
    const shouldTranslate = originalLanguage !== 'auto' && originalLanguage !== 'en';

    return this.transcriptsService.addSegment(meetingId, await this.getLocalUserId(), {
      speakerLabel: body.speakerLabel || 'Speaker',
      startMs,
      endMs,
      originalLanguage,
      originalText: text,
      englishText: shouldTranslate ? undefined : text,
      confidence: 0.85,
      tags: body.tags && body.tags.length > 0 ? body.tags : ['caption'],
    });
  }

  private async getLocalUserId(): Promise<string> {
    const user = await this.getLocalUser();
    return user.id;
  }

  /** Cheap stats for the extension popup to poll while capturing. */
  async getStats(token: string | undefined, meetingId: string) {
    this.assertLocalAccess(token);
    await this.assertLocalMeeting(meetingId);

    const meeting = await prisma.meeting.findUnique({
      where: { id: meetingId },
      select: { title: true, status: true, actualStartAt: true },
    });
    // `tags` is a JSON column, not a Postgres array - use Prisma's
    // `array_contains` JSON filter, not the array-typed `has`.
    const [segmentCount, participantCount, highlightCount] = await Promise.all([
      prisma.transcriptSegment.count({
        where: { meetingId, NOT: { tags: { array_contains: ['pinned'] } } },
      }),
      prisma.meetingParticipant.count({ where: { meetingId } }),
      prisma.transcriptSegment.count({
        where: { meetingId, tags: { array_contains: ['pinned'] } },
      }),
    ]);

    return {
      title: meeting?.title || '',
      status: meeting?.status || 'unknown',
      startedAtMs: meeting?.actualStartAt ? meeting.actualStartAt.getTime() : null,
      segmentCount,
      participantCount,
      highlightCount,
    };
  }
}
