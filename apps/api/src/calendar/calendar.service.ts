import { Injectable, BadRequestException, InternalServerErrorException, Logger } from '@nestjs/common';
import { prisma } from '@arcnotesai/db';
import { detectPlatformFromUrl } from '@arcnotesai/shared';

@Injectable()
export class CalendarService {
  private readonly log = new Logger('CalendarService');

  /**
   * Sync Google Calendar events for a user.
   * Fetches upcoming events and upserts them into the database.
   */
  async syncCalendar(userId: string) {
    const integration = await prisma.integration.findUnique({
      where: { userId_type: { userId, type: 'google_oauth' } },
    });

    if (!integration?.accessTokenEncrypted) {
      throw new BadRequestException('Google account not connected. Sign in with Google first.');
    }

    const now = new Date();
    const timeMin = now.toISOString();
    const timeMax = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

    let res: Response;
    try {
      res = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events?` +
          new URLSearchParams({
            timeMin,
            timeMax,
            singleEvents: 'true',
            orderBy: 'startTime',
            maxResults: '50',
          }),
        {
          headers: {
            Authorization: `Bearer ${integration.accessTokenEncrypted}`,
          },
        },
      );
    } catch (err: any) {
      this.log.error(`Network error contacting Google Calendar: ${err?.message}`);
      throw new InternalServerErrorException(`Network error contacting Google: ${err?.message}`);
    }

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      this.log.error(`Google Calendar ${res.status}: ${text}`);
      // 401/403 most often means token expired or scope missing
      if (res.status === 401 || res.status === 403) {
        throw new BadRequestException(
          `Google rejected the request (${res.status}). Try disconnecting and reconnecting your Google account on the Integrations page.`,
        );
      }
      throw new InternalServerErrorException(`Google Calendar error ${res.status}: ${text.slice(0, 200)}`);
    }

    const data = await res.json();
    const events: any[] = data.items || [];
    const synced: any[] = [];
    const skipped: { id: string; reason: string }[] = [];

    for (const event of events) {
      try {
        // Skip cancelled events and events without an id
        if (!event?.id || event.status === 'cancelled') {
          skipped.push({ id: event?.id || 'unknown', reason: 'cancelled or no id' });
          continue;
        }

        // Parse start/end - Google sometimes returns only `date` (all-day events)
        const startRaw = event.start?.dateTime || event.start?.date;
        const endRaw = event.end?.dateTime || event.end?.date;
        if (!startRaw || !endRaw) {
          skipped.push({ id: event.id, reason: 'missing start/end' });
          continue;
        }
        const startAt = new Date(startRaw);
        const endAt = new Date(endRaw);
        if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
          skipped.push({ id: event.id, reason: `invalid date (${startRaw} / ${endRaw})` });
          continue;
        }

        const meetingUrl = this.extractMeetingUrl(event);
        const platform = meetingUrl ? detectPlatformFromUrl(meetingUrl) : null;

        const calendarEvent = await prisma.calendarEvent.upsert({
          where: {
            userId_provider_externalEventId: {
              userId,
              provider: 'google',
              externalEventId: event.id,
            },
          },
          update: {
            title: event.summary || 'Untitled Event',
            description: event.description || null,
            startAt,
            endAt,
            meetingUrl,
            platform,
            rawPayload: event,
            syncedAt: new Date(),
          },
          create: {
            userId,
            provider: 'google',
            externalEventId: event.id,
            title: event.summary || 'Untitled Event',
            description: event.description || null,
            startAt,
            endAt,
            meetingUrl,
            platform,
            rawPayload: event,
          },
        });

        synced.push(calendarEvent);
      } catch (err: any) {
        this.log.error(`Failed to upsert event ${event?.id}: ${err?.message}`);
        skipped.push({ id: event?.id || 'unknown', reason: err?.message?.slice(0, 100) || 'unknown' });
      }
    }

    if (skipped.length > 0) {
      this.log.warn(`Skipped ${skipped.length} events: ${JSON.stringify(skipped.slice(0, 5))}`);
    }

    return { synced: synced.length, skipped: skipped.length, events: synced };
  }

  /**
   * Get upcoming events that have meeting links.
   */
  async getUpcomingEvents(userId: string) {
    return prisma.calendarEvent.findMany({
      where: {
        userId,
        startAt: { gte: new Date() },
        meetingUrl: { not: null },
      },
      orderBy: { startAt: 'asc' },
      take: 20,
    });
  }

  /**
   * Register a Google Calendar push notification channel.
   * Google will POST to webhookUrl whenever the user's primary calendar changes.
   * https://developers.google.com/calendar/api/guides/push
   */
  async registerWebhook(userId: string, webhookUrl: string) {
    const integration = await prisma.integration.findUnique({
      where: { userId_type: { userId, type: 'google_oauth' } },
    });
    if (!integration?.accessTokenEncrypted) {
      throw new Error('Google account not connected');
    }

    // Reuse existing channel if still valid
    if (integration.webhookExpiresAt && integration.webhookExpiresAt > new Date()) {
      return { reused: true, channelId: integration.webhookChannelId };
    }

    const channelId = `arcnotes-${userId}-${Date.now()}`;
    const expiration = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 days

    const res = await fetch(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events/watch',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${integration.accessTokenEncrypted}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id: channelId,
          type: 'web_hook',
          address: webhookUrl,
          expiration: String(expiration),
        }),
      },
    );

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Failed to register webhook: ${res.status} ${text}`);
    }

    const body = await res.json();
    await prisma.integration.update({
      where: { id: integration.id },
      data: {
        webhookChannelId: body.id || channelId,
        webhookResourceId: body.resourceId,
        webhookExpiresAt: body.expiration ? new Date(parseInt(body.expiration, 10)) : new Date(expiration),
      },
    });

    return { reused: false, channelId: body.id || channelId, resourceId: body.resourceId };
  }

  /** Unregister an active push channel. */
  async unregisterWebhook(userId: string) {
    const integration = await prisma.integration.findUnique({
      where: { userId_type: { userId, type: 'google_oauth' } },
    });
    if (!integration?.webhookChannelId || !integration.webhookResourceId) {
      return { stopped: false };
    }

    await fetch('https://www.googleapis.com/calendar/v3/channels/stop', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${integration.accessTokenEncrypted}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        id: integration.webhookChannelId,
        resourceId: integration.webhookResourceId,
      }),
    }).catch(() => {});

    await prisma.integration.update({
      where: { id: integration.id },
      data: { webhookChannelId: null, webhookResourceId: null, webhookExpiresAt: null },
    });
    return { stopped: true };
  }

  /**
   * Handle Google Calendar push notification.
   * The notification only tells us "something changed" - we re-sync the user's calendar.
   */
  async handleWebhook(channelId: string, resourceState: string) {
    if (resourceState === 'sync') {
      // Initial sync confirmation, no action needed
      return { received: true, action: 'sync_confirm' };
    }

    const integration = await prisma.integration.findFirst({
      where: { webhookChannelId: channelId },
    });
    if (!integration) {
      return { received: true, action: 'no_matching_channel' };
    }

    // Re-sync this user's calendar
    try {
      const result = await this.syncCalendar(integration.userId);
      return { received: true, action: 'resynced', synced: result.synced };
    } catch (err: any) {
      return { received: true, action: 'resync_failed', error: err?.message };
    }
  }

  /**
   * Extract meeting URL from Google Calendar event.
   * Checks hangout link, conference data, location, and description.
   */
  private extractMeetingUrl(event: any): string | null {
    // Google Meet link from conference data
    if (event.conferenceData?.entryPoints) {
      const videoEntry = event.conferenceData.entryPoints.find(
        (ep: any) => ep.entryPointType === 'video',
      );
      if (videoEntry?.uri) return videoEntry.uri;
    }

    // Hangout link
    if (event.hangoutLink) return event.hangoutLink;

    // Check location for meeting URLs
    if (event.location) {
      const meetUrlMatch = event.location.match(
        /https?:\/\/(meet\.google\.com|[\w.]*zoom\.us|teams\.microsoft\.com)\S+/,
      );
      if (meetUrlMatch) return meetUrlMatch[0];
    }

    // Check description for meeting URLs
    if (event.description) {
      const meetUrlMatch = event.description.match(
        /https?:\/\/(meet\.google\.com|[\w.]*zoom\.us|teams\.microsoft\.com)\S+/,
      );
      if (meetUrlMatch) return meetUrlMatch[0];
    }

    return null;
  }
}
