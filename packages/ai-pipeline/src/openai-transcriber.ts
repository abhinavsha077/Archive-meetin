import type { ITranscriber, TranscriptionResult } from './index';

/**
 * Real ASR via OpenAI Whisper.
 *
 * Sends each audio chunk to /v1/audio/transcriptions and returns the detected
 * text + language. The chunk MUST be a self-contained audio file (WebM, MP4,
 * MP3, WAV, etc.) - Whisper cannot parse stripped MediaRecorder fragments.
 *
 * Cost: ~$0.006 per minute of audio. A 10-second chunk = ~$0.001.
 *
 * Supports Hindi, English, and code-mixed speech via Whisper's auto language
 * detection.
 */
export class OpenAITranscriber implements ITranscriber {
  private apiKey: string;
  private model: string;
  private endpoint = 'https://api.openai.com/v1/audio/transcriptions';

  constructor(apiKey?: string, model?: string) {
    const key = apiKey || process.env.OPENAI_API_KEY;
    if (!key) {
      throw new Error('OPENAI_API_KEY is required for OpenAITranscriber');
    }
    this.apiKey = key;
    this.model = model || process.env.OPENAI_TRANSCRIBE_MODEL || 'whisper-1';
  }

  async transcribe(
    audioBuffer: Buffer,
    options?: { language?: string; chunkStartMs?: number; chunkDurationMs?: number },
  ): Promise<TranscriptionResult> {
    const startMs = options?.chunkStartMs ?? 0;
    const endMs = startMs + (options?.chunkDurationMs ?? 0);

    const form = new FormData();
    // The Blob filename hints content type to Whisper. WebM/Opus is fully supported.
    form.append('file', new Blob([audioBuffer as unknown as BlobPart], { type: 'audio/webm' }), 'chunk.webm');
    form.append('model', this.model);
    form.append('response_format', 'verbose_json');
    if (options?.language) form.append('language', options.language);

    const res = await fetch(this.endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.apiKey}` },
      body: form,
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Whisper ${res.status}: ${text.slice(0, 200)}`);
    }

    const body = (await res.json()) as {
      text?: string;
      language?: string;
      duration?: number;
      segments?: { text: string; start: number; end: number }[];
    };

    const detectedLang = (body.language || 'en').toLowerCase().startsWith('en') ? 'en' : (body.language || 'en');
    const fullText = (body.text || '').trim();

    // If Whisper returned nothing (silence), no segment.
    if (!fullText) return { segments: [] };

    return {
      segments: [
        {
          speakerLabel: 'Speaker 1', // diarization handled separately when available
          startMs,
          endMs: endMs || startMs + Math.round((body.duration || 0) * 1000),
          originalLanguage: detectedLang,
          originalText: fullText,
          confidence: 0.9,
        },
      ],
    };
  }
}
