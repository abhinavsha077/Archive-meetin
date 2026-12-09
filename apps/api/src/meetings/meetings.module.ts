import { Module } from '@nestjs/common';
import { MeetingsController, ShareController } from './meetings.controller';
import { MeetingsService } from './meetings.service';
import { AuthModule } from '../auth/auth.module';
import { RealtimeModule } from '../realtime/realtime.module';

@Module({
  imports: [AuthModule, RealtimeModule],
  controllers: [MeetingsController, ShareController],
  providers: [MeetingsService],
  exports: [MeetingsService],
})
export class MeetingsModule {}
