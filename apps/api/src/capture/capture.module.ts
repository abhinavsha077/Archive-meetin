import { Module } from '@nestjs/common';
import { CaptureController } from './capture.controller';
import { CaptureService } from './capture.service';
import { RealtimeModule } from '../realtime/realtime.module';
import { SummariesModule } from '../summaries/summaries.module';

@Module({
  imports: [RealtimeModule, SummariesModule],
  controllers: [CaptureController],
  providers: [CaptureService],
  exports: [CaptureService],
})
export class CaptureModule {}
