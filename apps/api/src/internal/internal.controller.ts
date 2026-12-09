import { Body, Controller, Headers, Post, UnauthorizedException } from '@nestjs/common';
import { MeetingsGateway } from '../realtime/meetings.gateway';

@Controller('internal')
export class InternalController {
  constructor(private readonly gateway: MeetingsGateway) {}

  /**
   * Internal endpoint for the worker / agent services to broadcast events
   * over WebSocket to web clients connected to a meeting room.
   * Authenticated via WORKER_API_TOKEN env var.
   */
  @Post('broadcast')
  broadcast(
    @Headers('x-worker-token') token: string | undefined,
    @Body() body: { meetingId: string; event: string; data: unknown },
  ) {
    const expected = process.env.WORKER_API_TOKEN;
    if (!expected) {
      throw new UnauthorizedException('WORKER_API_TOKEN not configured');
    }
    if (!token || token !== expected) {
      throw new UnauthorizedException('Invalid worker token');
    }

    this.gateway.broadcastToMeeting(body.meetingId, body.event, body.data);
    return { broadcast: true };
  }
}
