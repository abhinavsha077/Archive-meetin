import type { ITranslator, TranslationResult } from './index';

/**
 * Optional local sidecar translator for Argos/LibreTranslate-compatible APIs.
 *
 * Expected endpoint:
 *   POST {ARGOS_TRANSLATE_URL}/translate
 * Body:
 *   { q, source, target, format }
 */
export class ArgosTranslator implements ITranslator {
  private endpoint: string;

  constructor(endpoint?: string) {
    const baseUrl = endpoint || process.env.ARGOS_TRANSLATE_URL || 'http://localhost:5000';
    this.endpoint = `${baseUrl.replace(/\/+$/, '')}/translate`;
  }

  async translate(text: string, sourceLanguage: string): Promise<TranslationResult> {
    if (!text.trim() || sourceLanguage === 'en') {
      return { originalText: text, englishText: text, sourceLanguage };
    }

    const source = this.normalizeSourceLanguage(sourceLanguage);
    const res = await fetch(this.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        q: text,
        source,
        target: 'en',
        format: 'text',
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Argos translator ${res.status}: ${errBody.slice(0, 200)}`);
    }

    const body = (await res.json()) as {
      translatedText?: string;
      translated_text?: string;
    };

    return {
      originalText: text,
      englishText: (body.translatedText || body.translated_text || text).trim() || text,
      sourceLanguage,
    };
  }

  private normalizeSourceLanguage(sourceLanguage: string): string {
    if (!sourceLanguage || sourceLanguage === 'auto') return 'auto';
    if (sourceLanguage === 'hi-en') return 'hi';
    return sourceLanguage.split('-')[0] || sourceLanguage;
  }
}
