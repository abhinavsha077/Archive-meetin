import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { prisma } from '@arcnotesai/db';
import { detectPlatformFromUrl, generateShareToken } from '@arcnotesai/shared';
import { MeetingsGateway } from '../realtime/meetings.gateway';

@Injectable()
export class MeetingsService {
  constructor(private readonly gateway: MeetingsGateway) {}

  async listMeetings(opts: { userId: string; status?: string; limit: number }) {
    const where: any = { createdByUserId: opts.userId };
    if (opts.status) where.status = opts.status;
    const take = Number.isFinite(opts.limit) ? Math.min(Math.max(opts.limit, 1), 100) : 20;

    return prisma.meeting.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take,
      include: {
        _count: {
          select: {
            participants: true,
            segments: true,
            actionItems: true,
          },
        },
        summaries: {
          take: 1,
          orderBy: { version: 'desc' },
          select: { id: true },
        },
      },
    });
  }

  async getOwnedMeetingOrThrow(meetingId: string, userId: string) {
    const meeting = await prisma.meeting.findFirst({
      where: { id: meetingId, createdByUserId: userId },
      select: { id: true },
    });

    if (!meeting) throw new NotFoundException('Meeting not found');
    return meeting;
  }

  async getMeetingById(id: string, userId: string) {
    const meeting = await prisma.meeting.findFirst({
      where: { id, createdByUserId: userId },
      include: {
        participants: true,
        summaries: { orderBy: { version: 'desc' }, take: 1 },
        actionItems: true,
        segments: { orderBy: { startMs: 'asc' } },
        joinJobs: { orderBy: { scheduledFor: 'desc' }, take: 1 },
        _count: {
          select: {
            segments: true,
            actionItems: true,
            participants: true,
          },
        },
      },
    });

    if (!meeting) throw new NotFoundException('Meeting not found');
    return meeting;
  }

  async createFromLink(data: { userId: string; meetingUrl: string; title?: string; template?: string }) {
    const platform = detectPlatformFromUrl(data.meetingUrl);
    if (!platform) {
      throw new BadRequestException('Unsupported meeting platform');
    }

    return prisma.meeting.create({
      data: {
        title: data.title || `Meeting - ${new Date().toLocaleDateString()}`,
        platform,
        meetingUrl: data.meetingUrl,
        joinMode: 'extension',
        status: 'upcoming',
        shareToken: generateShareToken(),
        createdByUserId: data.userId,
      },
    });
  }

  async getLatestJoinJob(meetingId: string, userId: string) {
    await this.getOwnedMeetingOrThrow(meetingId, userId);
    return prisma.joinJob.findFirst({
      where: { meetingId },
      orderBy: { scheduledFor: 'desc' },
    });
  }

  async updateMeeting(meetingId: string, userId: string, data: { title?: string; scheduledStartAt?: string }) {
    await this.getOwnedMeetingOrThrow(meetingId, userId);
    const update: any = {};
    if (data.title !== undefined) {
      const title = data.title.trim();
      if (!title) throw new BadRequestException('Meeting title cannot be empty');
      update.title = title;
    }
    if (data.scheduledStartAt !== undefined) {
      const d = new Date(data.scheduledStartAt);
      if (Number.isNaN(d.getTime())) throw new BadRequestException('Invalid scheduledStartAt');
      update.scheduledStartAt = d;
    }
    return prisma.meeting.update({
      where: { id: meetingId },
      data: update,
    });
  }

  async deleteMeeting(meetingId: string, userId: string) {
    await this.getOwnedMeetingOrThrow(meetingId, userId);
    // schema has onDelete: Cascade for segments, summaries, action items,
    // participants, join jobs - Prisma will clean them up automatically.
    await prisma.meeting.delete({ where: { id: meetingId } });
    return { deleted: true };
  }

  async triggerJoin(meetingId: string, userId: string) {
    await this.getOwnedMeetingOrThrow(meetingId, userId);

    const meeting = await prisma.meeting.findUnique({
      where: { id: meetingId },
      select: { platform: true },
    });
    if (!meeting) throw new NotFoundException('Meeting not found');

    // Create a JoinJob for the agent service to pick up
    const job = await prisma.joinJob.create({
      data: {
        meetingId,
        platform: meeting.platform,
        joinMode: 'agent',
        scheduledFor: new Date(),
        status: 'scheduled',
      },
    });

    await prisma.meeting.update({
      where: { id: meetingId },
      data: { status: 'joining', joinMode: 'agent' },
    });

    this.gateway.broadcastToMeeting(meetingId, 'meeting.status', { meetingId, status: 'joining', jobId: job.id });
    return { success: true, status: 'joining', jobId: job.id };
  }

  async startCapture(meetingId: string, mode: string, userId: string) {
    await this.getOwnedMeetingOrThrow(meetingId, userId);
    await prisma.meeting.update({
      where: { id: meetingId },
      data: {
        status: 'active',
        recordingStatus: 'capturing',
        actualStartAt: new Date(),
        joinMode: mode,
      },
    });
    this.gateway.broadcastToMeeting(meetingId, 'meeting.status', { meetingId, status: 'active' });
    return { success: true, status: 'capturing' };
  }

  async stopCapture(meetingId: string, userId: string) {
    await this.getOwnedMeetingOrThrow(meetingId, userId);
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

  async getByShareToken(token: string) {
    const meeting = await prisma.meeting.findUnique({
      where: { shareToken: token },
      include: {
        participants: true,
        summaries: { orderBy: { version: 'desc' }, take: 1 },
        actionItems: true,
        segments: { orderBy: { startMs: 'asc' } },
      },
    });
    if (!meeting) throw new NotFoundException('Meeting not found');
    return meeting;
  }

  async searchMeetings(userId: string, query: string) {
    const q = query.trim();
    if (!q) return [];
    const ql = q.toLowerCase();

    const byTitle = await prisma.meeting.findMany({
      where: { createdByUserId: userId, title: { contains: q, mode: 'insensitive' } },
      include: { summaries: { take: 1, select: { id: true } }, _count: { select: { participants: true } } },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    const byTranscript = await prisma.meeting.findMany({
      where: {
        createdByUserId: userId,
        segments: {
          some: {
            OR: [
              { englishText: { contains: q, mode: 'insensitive' } },
              { originalText: { contains: q, mode: 'insensitive' } },
            ],
          },
        },
      },
      include: {
        summaries: { take: 1, select: { id: true } },
        _count: { select: { participants: true } },
        segments: {
          where: {
            OR: [
              { englishText: { contains: q, mode: 'insensitive' } },
              { originalText: { contains: q, mode: 'insensitive' } },
            ],
          },
          take: 2,
          orderBy: { startMs: 'asc' },
          select: { englishText: true, originalText: true, startMs: true, speakerLabel: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    // Merge with simple ranking: title matches first, then transcript matches
    const seen = new Set<string>();
    const results: any[] = [];
    for (const m of byTitle) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        results.push({ ...m, matchType: 'title', score: 2, snippets: [] });
      }
    }
    for (const m of byTranscript) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      const snippets = ((m as any).segments || []).map((s: any) => ({
        text: this.makeSnippet(s.englishText || s.originalText, ql),
        startMs: s.startMs,
        speakerLabel: s.speakerLabel,
      }));
      results.push({ ...m, matchType: 'transcript', score: 1, snippets });
    }
    return results;
  }

  /** Returns a ~80-char snippet centered around the first occurrence of query. */
  private makeSnippet(text: string, queryLower: string) {
    const idx = text.toLowerCase().indexOf(queryLower);
    if (idx < 0) return text.slice(0, 80);
    const start = Math.max(0, idx - 30);
    const end = Math.min(text.length, idx + queryLower.length + 50);
    return (start > 0 ? '...' : '') + text.slice(start, end) + (end < text.length ? '...' : '');
  }

  /** Toggle/update an action item's status. Returns the updated item. */
  async updateActionItem(meetingId: string, userId: string, itemId: string, data: { status?: string; title?: string; ownerName?: string }) {
    await this.getOwnedMeetingOrThrow(meetingId, userId);
    const item = await prisma.actionItem.findFirst({
      where: { id: itemId, meetingId },
    });
    if (!item) throw new NotFoundException('Action item not found');

    return prisma.actionItem.update({
      where: { id: itemId },
      data: {
        status: data.status ?? undefined,
        title: data.title ?? undefined,
        ownerName: data.ownerName ?? undefined,
      },
    });
  }

  /** Upsert participant roster from extension content script. */
  async upsertParticipants(meetingId: string, userId: string, participants: { displayName: string; isHost?: boolean; externalParticipantId?: string }[]) {
    await this.getOwnedMeetingOrThrow(meetingId, userId);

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

  /** Local Ask-AI: searches transcript for keywords from the question and returns matching segments as an answer. */
  async askAi(meetingId: string, userId: string, question: string) {
    await this.getOwnedMeetingOrThrow(meetingId, userId);
    const q = question.trim();
    if (!q) return { answer: 'Please provide a question.', sources: [] };

    // Tokenize question into significant words
    const stopwords = new Set(['the', 'a', 'an', 'is', 'are', 'was', 'were', 'what', 'who', 'when', 'where', 'why', 'how', 'did', 'does', 'do', 'this', 'that', 'in', 'on', 'of', 'to', 'and', 'or', 'i', 'we', 'you', 'they', 'it', 'be', 'been', 'me', 'my', 'our', 'their']);
    const tokens = q.toLowerCase().split(/\W+/).filter((t) => t.length > 2 && !stopwords.has(t));

    if (tokens.length === 0) {
      return { answer: 'Please ask a more specific question.', sources: [] };
    }

    const segments = await prisma.transcriptSegment.findMany({
      where: { meetingId },
      orderBy: { startMs: 'asc' },
    });

    // Score each segment by how many query tokens it contains
    const scored = segments
      .map((s) => {
        const text = s.englishText.toLowerCase();
        const matches = tokens.filter((t) => text.includes(t)).length;
        return { segment: s, score: matches };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    if (scored.length === 0) {
      return {
        answer: "I couldn't find anything relevant to that question in this meeting's transcript.",
        sources: [],
      };
    }

    const sources = scored.map(({ segment }) => ({
      id: segment.id,
      speakerLabel: segment.speakerLabel,
      startMs: segment.startMs,
      englishText: segment.englishText,
    }));

    const answer = `Based on the transcript, the most relevant moments are:\n\n` +
      sources.map((s, i) => `${i + 1}. ${s.speakerLabel} said: "${s.englishText}"`).join('\n');

    return { answer, sources };
  }
}
