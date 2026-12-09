import { Body, Controller, Get, Headers, Param, Post } from '@nestjs/common';
import { ExtensionLocalService } from './extension-local.service';

@Controller('extension/local')
export class ExtensionLocalController {
  constructor(private readonly extensionLocalService: ExtensionLocalService) {}

  @Post('start-capture')
  startCapture(
    @Headers('x-arcnotes-local-token') token: string | undefined,
    @Body() body: { meetingUrl: string; title?: string; attachToExisting?: boolean },
  ) {
    return this.extensionLocalService.startCapture(token, body);
  }

  @Post(':meetingId/ingest-chunk')
  ingestChunk(
    @Headers('x-arcnotes-local-token') token: string | undefined,
    @Param('meetingId') meetingId: string,
    @Body() body: { audioBase64: string; chunkIndex: number },
  ) {
    return this.extensionLocalService.ingestChunk(token, meetingId, body);
  }

  @Post(':meetingId/stop-capture')
  stopCapture(
    @Headers('x-arcnotes-local-token') token: string | undefined,
    @Param('meetingId') meetingId: string,
  ) {
    return this.extensionLocalService.stopCapture(token, meetingId);
  }

  @Post(':meetingId/participants')
  upsertParticipants(
    @Headers('x-arcnotes-local-token') token: string | undefined,
    @Param('meetingId') meetingId: string,
    @Body() body: { participants: { displayName: string; isHost?: boolean; externalParticipantId?: string }[] },
  ) {
    return this.extensionLocalService.upsertParticipants(token, meetingId, body.participants || []);
  }

  @Post(':meetingId/highlight')
  pinHighlight(
    @Headers('x-arcnotes-local-token') token: string | undefined,
    @Param('meetingId') meetingId: string,
    @Body() body: { note?: string; atMs?: number },
  ) {
    return this.extensionLocalService.pinHighlight(token, meetingId, body);
  }

  /**
   * POST /extension/local/:meetingId/segment
   * Receives a pre-transcribed text segment (e.g. scraped from Meet's
   * live captions in the content script). Translation is applied
   * server-side if the segment isn't English.
   */
  @Post(':meetingId/segment')
  ingestTextSegment(
    @Headers('x-arcnotes-local-token') token: string | undefined,
    @Param('meetingId') meetingId: string,
    @Body() body: {
      speakerLabel: string;
      originalText: string;
      originalLanguage?: string;
      startMs?: number;
      endMs?: number;
      tags?: string[];
    },
  ) {
    return this.extensionLocalService.ingestTextSegment(token, meetingId, body);
  }

  @Get(':meetingId/stats')
  getStats(
    @Headers('x-arcnotes-local-token') token: string | undefined,
    @Param('meetingId') meetingId: string,
  ) {
    return this.extensionLocalService.getStats(token, meetingId);
  }
}
