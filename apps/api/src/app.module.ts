import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { MeetingsModule } from './meetings/meetings.module';
import { CalendarModule } from './calendar/calendar.module';
import { TranscriptsModule } from './transcripts/transcripts.module';
import { SummariesModule } from './summaries/summaries.module';
import { RealtimeModule } from './realtime/realtime.module';
import { ExtensionLocalModule } from './extension-local/extension-local.module';
import { InternalModule } from './internal/internal.module';
import { CaptureModule } from './capture/capture.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    RealtimeModule,
    AuthModule,
    MeetingsModule,
    CalendarModule,
    TranscriptsModule,
    SummariesModule,
    ExtensionLocalModule,
    InternalModule,
    CaptureModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
