import type { ITranscriber, TranscriptionResult } from './index';

/**
 * Mock transcriber for development.
 * Returns placeholder transcript segments.
 */
export class MockTranscriber implements ITranscriber {
  async transcribe(
    _audioBuffer: Buffer,
    _options?: { language?: string; chunkStartMs?: number; chunkDurationMs?: number },
  ): Promise<TranscriptionResult> {
    // Simulate processing delay
    await new Promise((resolve) => setTimeout(resolve, 500));

    return {
      segments: [
        {
          speakerLabel: 'Speaker 1',
          startMs: 0,
          endMs: 5000,
          originalLanguage: 'en',
          originalText: 'Good morning everyone, let\'s get started with today\'s standup.',
          confidence: 0.95,
        },
        {
          speakerLabel: 'Speaker 2',
          startMs: 5500,
          endMs: 15000,
          originalLanguage: 'hi-en',
          originalText: 'Haan, maine kal wala task complete kar diya hai, aur aaj main new feature pe kaam karunga.',
          confidence: 0.88,
        },
        {
          speakerLabel: 'Speaker 1',
          startMs: 15500,
          endMs: 22000,
          originalLanguage: 'en',
          originalText: 'Great, any blockers from your side? We need to finalize the API by Thursday.',
          confidence: 0.93,
        },
        {
          speakerLabel: 'Speaker 3',
          startMs: 22500,
          endMs: 35000,
          originalLanguage: 'hi-en',
          originalText: 'Mera ek blocker hai - design team se mujhe updated mockups chahiye, bina uske frontend nahi ban payega.',
          confidence: 0.85,
        },
      ],
    };
  }
}
