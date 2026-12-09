import type { ITranslator, TranslationResult } from './index';

/**
 * Tries translators in order. If one fails or returns unchanged text for a
 * non-English input, the next provider gets a chance.
 */
export class FallbackTranslator implements ITranslator {
  constructor(private readonly providers: ITranslator[]) {}

  async translate(text: string, sourceLanguage: string): Promise<TranslationResult> {
    let lastResult: TranslationResult | null = null;
    let lastError: unknown = null;

    for (const provider of this.providers) {
      try {
        const result = await provider.translate(text, sourceLanguage);
        lastResult = result;
        if (this.isUseful(text, sourceLanguage, result.englishText)) {
          return result;
        }
      } catch (err) {
        lastError = err;
      }
    }

    if (lastResult) return lastResult;
    if (lastError) throw lastError;

    return { originalText: text, englishText: text, sourceLanguage };
  }

  private isUseful(originalText: string, sourceLanguage: string, englishText: string): boolean {
    if (sourceLanguage === 'en') return true;
    if (!originalText.trim()) return true;
    return englishText.trim().toLowerCase() !== originalText.trim().toLowerCase();
  }
}
