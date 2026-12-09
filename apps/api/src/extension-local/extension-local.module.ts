import { Module } from '@nestjs/common';
import { ExtensionLocalController } from './extension-local.controller';
import { ExtensionLocalService } from './extension-local.service';
import { TranscriptsModule } from '../transcripts/transcripts.module';
import { RealtimeModule } from '../realtime/realtime.module';

@Module({
  imports: [TranscriptsModule, RealtimeModule],
  controllers: [ExtensionLocalController],
  providers: [ExtensionLocalService],
})
export class ExtensionLocalModule {}
