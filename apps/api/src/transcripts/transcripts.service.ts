import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { prisma } from '@arcnotesai/db';
import {
  createTranscriber,
  createTranslator,
  getTranslationProviderName,
  isUsingRealAi,
  type ITranscriber,
  type ITranslator,
} from '@arcnotesai/ai-pipeline';
import { MeetingsGateway } from '../realtime/meetings.gateway';

const CHUNK_DURATION_MS = parseInt(process.env.EXTENSION_CHUNK_DURATION_MS || '10000', 10);

@Injectable()
export class TranscriptsService {
  private readonly log = new Logger('TranscriptsService');
  private transcriber: ITranscriber = createTranscriber();
  private translator: ITranslator = createTranslator();

  constructor(private readonly gateway: MeetingsGateway) {
    this.log.log(`AI pipeline mode: ${isUsingRealAi() ? 'REAL (OpenAI)' : 'LOCAL CAPTIONS / NO AUDIO ASR'}`);
    this.log.log(`Translation provider: ${getTranslationProviderName()}`);
  }

  private async assertMeetingOwner(meetingId: string, userId: string) {
    const meeting = await prisma.meeting.findFirst({
      where: { id: meetingId, createdByUserId: userId },
      select: { id: true },
    });
    if (!meeting) throw new NotFoundException('Meeting not found');
  }

  async getSegments(meetingId: string, userId: string) {
    await this.assertMeetingOwner(meetingId, userId);
    return prisma.transcriptSegment.findMany({
      where: { meetingId },
      orderBy: { startMs: 'asc' },
      include: { participant: { select: { displayName: true } } },
    });
  }

  async addSegment(
    meetingId: string,
    userId: string,
    data: {
      speakerLabel: string;
      startMs: number;
      endMs: number;
      originalLanguage: string;
      originalText: string;
      englishText?: string;
      confidence?: number;
      tags?: string[];
    },
  ) {
    await this.assertMeetingOwner(meetingId, userId);

    // If englishText not supplied, run through translator
    const englishText =
      data.englishText
      ?? (await this.translator.translate(data.originalText, data.originalLanguage)).englishText;

    const segment = await prisma.transcriptSegment.create({
      data: {
        meetingId,
        speakerLabel: data.speakerLabel,
        startMs: data.startMs,
        endMs: data.endMs,
        originalLanguage: data.originalLanguage,
        originalText: data.originalText,
        englishText,
        confidence: data.confidence || 0,
        tags: data.tags || [],
      },
    });
    this.gateway.broadcastToMeeting(meetingId, 'transcript.segment', segment);
    return segment;
  }

  async ingestChunk(meetingId: string, userId: string, data: { audioBase64: string; chunkIndex: number }) {
    await this.assertMeetingOwner(meetingId, userId);
    return this.ingestLocalChunk(meetingId, data);
  }

  async ingestLocalChunk(meetingId: string, data: { audioBase64: string; chunkIndex: number }) {
    const meeting = await prisma.meeting.findUnique({
      where: { id: meetingId },
      select: { id: true },
    });
    if (!meeting) throw new NotFoundException('Meeting not found');

    // No real transcriber configured -> don't fabricate fake transcripts.
    // The extension should also be skipping audio uploads in this case
    // (start-capture returns recordAudio: false), so this is just a guard.
    if (!isUsingRealAi()) {
      return { skipped: true, reason: 'no_transcriber_configured' };
    }

    return this.processChunkWithRealAi(meetingId, data);
  }

  private async processChunkWithRealAi(
    meetingId: string,
    data: { audioBase64: string; chunkIndex: number },
  ) {
    const startMs = data.chunkIndex * CHUNK_DURATION_MS;

    let audioBuffer: Buffer;
    try {
      audioBuffer = Buffer.from(data.audioBase64, 'base64');
    } catch (err: any) {
      this.log.error(`Failed to decode audio chunk: ${err?.message}`);
      return { skipped: true, reason: 'decode_failed' };
    }

    if (audioBuffer.length < 1000) {
      // Almost-empty chunks (silence with no encoded data) -> skip
      return { skipped: true, reason: 'empty_audio' };
    }

    let asrResult;
    try {
      asrResult = await this.transcriber.transcribe(audioBuffer, {
        chunkStartMs: startMs,
        chunkDurationMs: CHUNK_DURATION_MS,
      });
    } catch (err: any) {
      this.log.error(`Whisper failed for chunk ${data.chunkIndex}: ${err?.message}`);
      return { skipped: true, reason: 'whisper_failed', error: err?.message };
    }

    if (!asrResult.segments.length) {
      return { skipped: true, reason: 'silence' };
    }

    const created: any[] = [];
    for (const asr of asrResult.segments) {
      // Translate non-English to English. For English, no API call.
      let englishText = asr.originalText;
      if (asr.originalLanguage !== 'en') {
        try {
          const translated = await this.translator.translate(asr.originalText, asr.originalLanguage);
          englishText = translated.englishText;
        } catch (err: any) {
          this.log.warn(`Translation failed (using original): ${err?.message}`);
        }
      }

      const segment = await prisma.transcriptSegment.create({
        data: {
          meetingId,
          speakerLabel: asr.speakerLabel,
          startMs: asr.startMs,
          endMs: asr.endMs || asr.startMs + CHUNK_DURATION_MS,
          originalLanguage: asr.originalLanguage,
          originalText: asr.originalText,
          englishText,
          confidence: asr.confidence,
          tags: [],
        },
      });

      this.gateway.broadcastToMeeting(meetingId, 'transcript.segment', segment);
      created.push(segment);
    }

    return { segments: created };
  }

  /** Rename all segments matching `oldLabel` to `newLabel` for a meeting. */
  async renameSpeaker(meetingId: string, userId: string, oldLabel: string, newLabel: string) {
    await this.assertMeetingOwner(meetingId, userId);
    const result = await prisma.transcriptSegment.updateMany({
      where: { meetingId, speakerLabel: oldLabel },
      data: { speakerLabel: newLabel },
    });
    this.gateway.broadcastToMeeting(meetingId, 'speaker.renamed', { oldLabel, newLabel, count: result.count });
    return { updated: result.count };
  }
}
