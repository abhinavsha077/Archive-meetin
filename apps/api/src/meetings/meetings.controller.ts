import { Controller, Get, Post, Patch, Delete, Param, Body, Query, UseGuards } from '@nestjs/common';
import { MeetingsService } from './meetings.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/jwt.strategy';

// ── Public endpoints (no auth needed) ───────────────────────

@Controller('share')
export class ShareController {
  constructor(private readonly meetingsService: MeetingsService) {}

  @Get(':token')
  getSharedMeeting(@Param('token') token: string) {
    return this.meetingsService.getByShareToken(token);
  }
}

// ── Authenticated meetings endpoints ─────────────────────────

@UseGuards(JwtAuthGuard)
@Controller('meetings')
export class MeetingsController {
  constructor(private readonly meetingsService: MeetingsService) {}

  @Get('search')
  searchMeetings(
    @CurrentUser() user: AuthUser,
    @Query('q') q: string,
  ) {
    return this.meetingsService.searchMeetings(user.id, q || '');
  }

  @Get()
  listMeetings(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
  ) {
    return this.meetingsService.listMeetings({
      userId: user.id,
      status,
      limit: limit ? parseInt(limit, 10) : 20,
    });
  }

  @Get(':id')
  getMeeting(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.meetingsService.getMeetingById(id, user.id);
  }

  @Post('from-link')
  createFromLink(
    @CurrentUser() user: AuthUser,
    @Body() body: { meetingUrl: string; title?: string; template?: string },
  ) {
    return this.meetingsService.createFromLink({ ...body, userId: user.id });
  }

  @Post(':id/join')
  joinMeeting(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.meetingsService.triggerJoin(id, user.id);
  }

  @Get(':id/join-job')
  getJoinJob(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.meetingsService.getLatestJoinJob(id, user.id);
  }

  @Post(':id/start-extension-capture')
  startExtensionCapture(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.meetingsService.startCapture(id, 'extension', user.id);
  }

  @Post(':id/stop-capture')
  stopCapture(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.meetingsService.stopCapture(id, user.id);
  }

  @Post(':id/ask')
  askAi(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { question: string },
  ) {
    return this.meetingsService.askAi(id, user.id, body.question);
  }

  @Patch(':id/action-items/:itemId')
  updateActionItem(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: { status?: string; title?: string; ownerName?: string },
  ) {
    return this.meetingsService.updateActionItem(id, user.id, itemId, body);
  }

  @Post(':id/participants')
  upsertParticipants(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { participants: { displayName: string; isHost?: boolean; externalParticipantId?: string }[] },
  ) {
    return this.meetingsService.upsertParticipants(id, user.id, body.participants || []);
  }

  @Patch(':id')
  updateMeeting(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { title?: string; scheduledStartAt?: string },
  ) {
    return this.meetingsService.updateMeeting(id, user.id, body);
  }

  @Delete(':id')
  deleteMeeting(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.meetingsService.deleteMeeting(id, user.id);
  }
}
