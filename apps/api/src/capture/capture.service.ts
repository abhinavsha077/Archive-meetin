import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { prisma } from '@arcnotesai/db';
import {
  CreateCaptureSessionDto,
  RegisterAudioStemDto,
  IngestBatchRequest,
  IngestBatchResponse,
} from '@arcnotesai/shared';
import { MeetingsGateway } from '../realtime/meetings.gateway';
import { SummariesService } from '../summaries/summaries.service';

@Injectable()
export class CaptureService {
  private readonly log = new Logger('CaptureService');

  constructor(
    private readonly gateway: MeetingsGateway,
    private readonly summariesService: SummariesService,
  ) {}

  async createSession(dto: CreateCaptureSessionDto, userId?: string) {
    const meeting = await prisma.meeting.findUnique({
      where: { id: dto.meetingId },
    });
    if (!meeting) {
      throw new NotFoundException(`Meeting ${dto.meetingId} not found`);
    }

    const session = await prisma.captureSession.create({
      data: {
        meetingId: dto.meetingId,
        userId: userId || meeting.createdByUserId,
        deviceId: dto.deviceId,
        status: 'RECORDING',
        startedAt: new Date(),
      },
    });

    // Mirror status to meeting
    await prisma.meeting.update({
      where: { id: dto.meetingId },
      data: { status: 'active', recordingStatus: 'capturing' },
    });

    this.gateway.broadcastToMeeting(dto.meetingId, 'capture.session_started', {
      sessionId: session.id,
      meetingId: dto.meetingId,
      deviceId: dto.deviceId,
    });

    this.log.log(`Created capture session ${session.id} for meeting ${dto.meetingId}`);
    return session;
  }

  async registerStem(sessionId: string, dto: RegisterAudioStemDto) {
    const session = await prisma.captureSession.findUnique({
      where: { id: sessionId },
    });
    if (!session) {
      throw new NotFoundException(`Capture session ${sessionId} not found`);
    }

    const stem = await prisma.audioStem.upsert({
      where: {
        sessionId_source: {
          sessionId,
          source: dto.source,
        },
      },
      create: {
        sessionId,
        source: dto.source,
        deviceName: dto.deviceName,
        sampleRate: dto.sampleRate || 48000,
        channels: dto.channels || 1,
        localRecordingPath: dto.localRecordingPath,
      },
      update: {
        deviceName: dto.deviceName,
        sampleRate: dto.sampleRate || 48000,
        channels: dto.channels || 1,
        localRecordingPath: dto.localRecordingPath,
      },
    });

    this.log.log(`Registered stem ${stem.id} (${dto.source}) for session ${sessionId}`);
    return stem;
  }

  async ingestBatch(sessionId: string, batch: IngestBatchRequest): Promise<IngestBatchResponse> {
    const session = await prisma.captureSession.findUnique({
      where: { id: sessionId },
      include: { stems: true, meeting: true },
    });
    if (!session) {
      throw new NotFoundException(`Capture session ${sessionId} not found`);
    }

    if (batch.protocolVersion !== 1) {
      throw new BadRequestException(`Unsupported protocol version: ${batch.protocolVersion}`);
    }

    let acceptedCount = 0;

    for (const item of batch.segments) {
      // Find or create stem
      let stem = session.stems.find((s) => s.source === item.source);
      if (!stem) {
        stem = await prisma.audioStem.create({
          data: {
            sessionId,
            source: item.source,
            sampleRate: 48000,
            channels: 1,
          },
        });
        session.stems.push(stem);
      }

      const speakerOrigin = item.source === 'MIC' ? 'LOCAL' : 'REMOTE';
      const speakerLabel = item.source === 'MIC' ? 'You (Local)' : 'Meeting (Remote)';

      // 1. Upsert into CaptureSegment (idempotent by sessionId + segmentKey)
      const existing = await prisma.captureSegment.findUnique({
        where: {
          sessionId_segmentKey: {
            sessionId,
            segmentKey: item.segmentKey,
          },
        },
      });

      if (!existing || existing.revision < item.revision) {
        await prisma.captureSegment.upsert({
          where: {
            sessionId_segmentKey: {
              sessionId,
              segmentKey: item.segmentKey,
            },
          },
          create: {
            sessionId,
            stemId: stem.id,
            segmentKey: item.segmentKey,
            revision: item.revision,
            sequence: item.sequence,
            state: item.state,
            speakerOrigin,
            startMs: item.startMs,
            endMs: item.endMs,
            text: item.text,
            languageCode: item.languageCode || 'en',
            confidence: item.confidence,
          },
          update: {
            revision: item.revision,
            sequence: item.sequence,
            state: item.state,
            speakerOrigin,
            startMs: item.startMs,
            endMs: item.endMs,
            text: item.text,
            languageCode: item.languageCode || 'en',
            confidence: item.confidence,
          },
        });

        // 2. Mirror into canonical TranscriptSegment for dashboard
        const transcriptSegment = await prisma.transcriptSegment.create({
          data: {
            meetingId: session.meetingId,
            speakerLabel,
            source: item.source,
            speakerOrigin,
            segmentKey: item.segmentKey,
            state: item.state,
            startMs: item.startMs,
            endMs: item.endMs,
            originalLanguage: item.languageCode || 'en',
            originalText: item.text,
            englishText: item.text, // Translated in background if needed
            confidence: item.confidence || 0.9,
          },
        });

        // Broadcast to live meeting clients
        this.gateway.broadcastToMeeting(session.meetingId, 'transcript.segment', {
          ...transcriptSegment,
          speakerOrigin,
          source: item.source,
        });

        acceptedCount++;
      }
    }

    return {
      accepted: acceptedCount,
      batchId: batch.batchId,
      sessionId,
      cursor: Date.now(),
    };
  }

  async completeSession(sessionId: string) {
    const session = await prisma.captureSession.findUnique({
      where: { id: sessionId },
      include: { meeting: true },
    });
    if (!session) {
      throw new NotFoundException(`Capture session ${sessionId} not found`);
    }

    await prisma.captureSession.update({
      where: { id: sessionId },
      data: {
        status: 'STOPPED',
        endedAt: new Date(),
      },
    });

    await prisma.meeting.update({
      where: { id: session.meetingId },
      data: {
        status: 'completed',
        recordingStatus: 'saved',
        actualEndAt: new Date(),
      },
    });

    this.gateway.broadcastToMeeting(session.meetingId, 'capture.session_completed', {
      sessionId,
      meetingId: session.meetingId,
    });

    // Trigger meeting summarization in background
    const userId = session.userId || session.meeting.createdByUserId;
    this.summariesService
      .generateSummary(session.meetingId, userId)
      .catch((err) => this.log.error(`Summary generation failed for ${session.meetingId}: ${err.message}`));

    this.log.log(`Completed capture session ${sessionId} for meeting ${session.meetingId}`);
    return { success: true, sessionId, meetingId: session.meetingId };
  }

  async getSession(sessionId: string) {
    const session = await prisma.captureSession.findUnique({
      where: { id: sessionId },
      include: { stems: true, segments: true },
    });
    if (!session) {
      throw new NotFoundException(`Capture session ${sessionId} not found`);
    }
    return session;
  }
}
