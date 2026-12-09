import { Body, Controller, Get, Headers, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { CalendarService } from './calendar.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/jwt.strategy';

@Controller('calendar')
export class CalendarController {
  constructor(private readonly calendarService: CalendarService) {}

  @UseGuards(JwtAuthGuard)
  @Post('sync')
  sync(@CurrentUser() user: AuthUser) {
    return this.calendarService.syncCalendar(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('events')
  listEvents(@CurrentUser() user: AuthUser) {
    return this.calendarService.getUpcomingEvents(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('webhook/register')
  async registerWebhook(@CurrentUser() user: AuthUser, @Req() req: Request) {
    const base = process.env.PUBLIC_API_URL || `${req.protocol}://${req.get('host')}`;
    const webhookUrl = `${base}/calendar/webhook`;
    return this.calendarService.registerWebhook(user.id, webhookUrl);
  }

  @UseGuards(JwtAuthGuard)
  @Post('webhook/unregister')
  unregisterWebhook(@CurrentUser() user: AuthUser) {
    return this.calendarService.unregisterWebhook(user.id);
  }

  /**
   * POST /calendar/webhook
   * Google Calendar push notification - no auth (verified via channel ID).
   * Headers from Google:
   *   x-goog-channel-id, x-goog-resource-id, x-goog-resource-state
   */
  @Post('webhook')
  webhook(
    @Headers('x-goog-channel-id') channelId: string,
    @Headers('x-goog-resource-state') resourceState: string,
  ) {
    if (!channelId) return { received: true, action: 'no_channel' };
    return this.calendarService.handleWebhook(channelId, resourceState || 'exists');
  }
}
