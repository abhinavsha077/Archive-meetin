import type { ITranscriber, TranscriptionResult } from './index';

export class NoopTranscriber implements ITranscriber {
  async transcribe(): Promise<TranscriptionResult> {
    return { segments: [] };
  }
}
