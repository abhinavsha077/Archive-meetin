// ─── AI Pipeline Interfaces ─────────────────────────────────
// These interfaces define the contract for AI providers.

export interface TranscriptionResult {
  segments: {
    speakerLabel: string;
    startMs: number;
    endMs: number;
    originalLanguage: string;
    originalText: string;
    confidence: number;
  }[];
}

export interface TranslationResult {
  originalText: string;
  englishText: string;
  sourceLanguage: string;
}

export interface SummaryResult {
  abstractText: string;
  keyTakeaways: string[];
  decisions: string[];
  blockers: string[];
  nextSteps: string[];
}

export interface ActionItemResult {
  title: string;
  ownerName?: string;
  dueDate?: string;
  confidence: number;
  sourceSegmentIds: string[];
}

export interface FollowUpEmailResult {
  subject: string;
  body: string;
}

/** Transcription provider interface */
export interface ITranscriber {
  transcribe(
    audioBuffer: Buffer,
    options?: { language?: string; chunkStartMs?: number; chunkDurationMs?: number },
  ): Promise<TranscriptionResult>;
}

/** Translation provider interface */
export interface ITranslator {
  translate(text: string, sourceLanguage: string): Promise<TranslationResult>;
}

/** Summarization provider interface */
export interface ISummarizer {
  summarize(segments: { speakerLabel: string; englishText: string; startMs: number }[]): Promise<SummaryResult>;
  extractActionItems(segments: { speakerLabel: string; englishText: string; startMs: number; id: string }[]): Promise<ActionItemResult[]>;
  generateFollowUpEmail(summary: SummaryResult, meetingTitle: string): Promise<FollowUpEmailResult>;
}

export { MockTranscriber } from './mock-transcriber';
export { MockTranslator } from './mock-translator';
export { LocalExtractiveSummarizer, MockSummarizer } from './mock-summarizer';
export { OpenAITranscriber } from './openai-transcriber';
export { OpenAITranslator } from './openai-translator';
export { NoopTranscriber } from './noop-transcriber';
export { NoopTranslator } from './noop-translator';
export { HinglishGlossaryTranslator } from './hinglish-glossary-translator';
export { ArgosTranslator } from './argos-translator';
export { FallbackTranslator } from './fallback-translator';

import { OpenAITranscriber } from './openai-transcriber';
import { OpenAITranslator } from './openai-translator';
import { NoopTranscriber } from './noop-transcriber';
import { NoopTranslator } from './noop-translator';
import { HinglishGlossaryTranslator } from './hinglish-glossary-translator';
import { ArgosTranslator } from './argos-translator';
import { FallbackTranslator } from './fallback-translator';

export type TranslationProvider = 'auto' | 'none' | 'glossary' | 'argos' | 'openai';

/**
 * Returns a real OpenAI Whisper transcriber when OPENAI_API_KEY is set.
 * Without OpenAI, audio ASR is intentionally disabled; the local extension
 * uses Google Meet caption scraping instead of fabricated transcript text.
 */
export function createTranscriber(): ITranscriber {
  if (process.env.OPENAI_API_KEY) {
    return new OpenAITranscriber();
  }
  return new NoopTranscriber();
}

export function createTranslator(): ITranslator {
  const provider = normalizeTranslationProvider(process.env.TRANSLATION_PROVIDER);

  if (provider === 'none') {
    return new NoopTranslator();
  }

  if (provider === 'glossary') {
    return new FallbackTranslator([
      new HinglishGlossaryTranslator(),
      new NoopTranslator(),
    ]);
  }

  if (provider === 'argos') {
    return new FallbackTranslator([
      new ArgosTranslator(),
      new HinglishGlossaryTranslator(),
      new NoopTranslator(),
    ]);
  }

  if (provider === 'openai') {
    return new FallbackTranslator([
      new OpenAITranslator(),
      new HinglishGlossaryTranslator(),
      new NoopTranslator(),
    ]);
  }

  if (process.env.OPENAI_API_KEY) {
    return new FallbackTranslator([
      new OpenAITranslator(),
      new HinglishGlossaryTranslator(),
      new NoopTranslator(),
    ]);
  }

  if (process.env.ARGOS_TRANSLATE_URL) {
    return new FallbackTranslator([
      new ArgosTranslator(),
      new HinglishGlossaryTranslator(),
      new NoopTranslator(),
    ]);
  }

  return new FallbackTranslator([
    new HinglishGlossaryTranslator(),
    new NoopTranslator(),
  ]);
}

export function isUsingRealAi(): boolean {
  return Boolean(process.env.OPENAI_API_KEY);
}

export function getTranslationProviderName(): TranslationProvider {
  return normalizeTranslationProvider(process.env.TRANSLATION_PROVIDER);
}

function normalizeTranslationProvider(value: string | undefined): TranslationProvider {
  const normalized = (value || 'auto').trim().toLowerCase();
  if (
    normalized === 'auto'
    || normalized === 'none'
    || normalized === 'glossary'
    || normalized === 'argos'
    || normalized === 'openai'
  ) {
    return normalized;
  }
  return 'auto';
}
