import { Module } from '@nestjs/common';
import { MeetingsGateway } from './meetings.gateway';

@Module({
  providers: [MeetingsGateway],
  exports: [MeetingsGateway],
})
export class RealtimeModule {}
