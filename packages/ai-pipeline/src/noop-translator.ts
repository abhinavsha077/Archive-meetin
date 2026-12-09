import type { ITranslator, TranslationResult } from './index';

/**
 * Safe local fallback: never fabricates translation.
 * Stores original text as English text so downstream summaries/search still work.
 */
export class NoopTranslator implements ITranslator {
  async translate(text: string, sourceLanguage: string): Promise<TranslationResult> {
    return {
      originalText: text,
      englishText: text,
      sourceLanguage,
    };
  }
}
