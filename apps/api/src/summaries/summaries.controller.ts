import { Controller, Post, Param, UseGuards } from '@nestjs/common';
import { SummariesService } from './summaries.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/jwt.strategy';

@UseGuards(JwtAuthGuard)
@Controller('meetings/:meetingId')
export class SummariesController {
  constructor(private readonly summariesService: SummariesService) {}

  /** POST /meetings/:meetingId/generate-summary */
  @Post('generate-summary')
  async generateSummary(@CurrentUser() user: AuthUser, @Param('meetingId') meetingId: string) {
    return this.summariesService.generateSummary(meetingId, user.id);
  }

  /** POST /meetings/:meetingId/regenerate-summary - wipes prior summary + action items, then regenerates */
  @Post('regenerate-summary')
  async regenerateSummary(@CurrentUser() user: AuthUser, @Param('meetingId') meetingId: string) {
    return this.summariesService.generateSummary(meetingId, user.id, { regenerate: true });
  }

  /** POST /meetings/:meetingId/generate-followup-email */
  @Post('generate-followup-email')
  async generateFollowUpEmail(@CurrentUser() user: AuthUser, @Param('meetingId') meetingId: string) {
    return this.summariesService.generateFollowUpEmail(meetingId, user.id);
  }

  /** POST /meetings/:meetingId/export */
  @Post('export')
  async exportMeeting(@CurrentUser() user: AuthUser, @Param('meetingId') meetingId: string) {
    return this.summariesService.exportMeeting(meetingId, user.id);
  }
}
