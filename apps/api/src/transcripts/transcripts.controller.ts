import { Controller, Get, Post, Patch, Param, Body, UseGuards } from '@nestjs/common';
import { TranscriptsService } from './transcripts.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/jwt.strategy';

@UseGuards(JwtAuthGuard)
@Controller('meetings/:meetingId')
export class TranscriptsController {
  constructor(private readonly transcriptsService: TranscriptsService) {}

  /** GET /meetings/:meetingId/transcript */
  @Get('transcript')
  async getTranscript(@CurrentUser() user: AuthUser, @Param('meetingId') meetingId: string) {
    return this.transcriptsService.getSegments(meetingId, user.id);
  }

  /** POST /meetings/:meetingId/transcript/segments - manual segment add */
  @Post('transcript/segments')
  async addSegment(
    @CurrentUser() user: AuthUser,
    @Param('meetingId') meetingId: string,
    @Body() body: {
      speakerLabel: string;
      startMs: number;
      endMs: number;
      originalLanguage: string;
      originalText: string;
      englishText: string;
      confidence?: number;
      tags?: string[];
    },
  ) {
    return this.transcriptsService.addSegment(meetingId, user.id, body);
  }

  /** POST /meetings/:meetingId/ingest-chunk - receive audio chunks from authenticated clients */
  @Post('ingest-chunk')
  async ingestChunk(
    @CurrentUser() user: AuthUser,
    @Param('meetingId') meetingId: string,
    @Body() body: { audioBase64: string; chunkIndex: number },
  ) {
    return this.transcriptsService.ingestChunk(meetingId, user.id, body);
  }

  /** PATCH /meetings/:meetingId/transcript/speaker - rename a speaker across all segments */
  @Patch('transcript/speaker')
  async renameSpeaker(
    @CurrentUser() user: AuthUser,
    @Param('meetingId') meetingId: string,
    @Body() body: { oldLabel: string; newLabel: string },
  ) {
    return this.transcriptsService.renameSpeaker(meetingId, user.id, body.oldLabel, body.newLabel);
  }
}
