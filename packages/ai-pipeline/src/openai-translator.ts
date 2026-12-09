import type { ITranslator, TranslationResult } from './index';

/**
 * Real translator via OpenAI chat completions.
 *
 * Translates non-English text to English while preserving meaning and tone.
 * Cheap (gpt-4o-mini) and handles Hindi-English code-mixed input well.
 *
 * Returns originalText unchanged when sourceLanguage is English.
 */
export class OpenAITranslator implements ITranslator {
  private apiKey: string;
  private model: string;
  private endpoint = 'https://api.openai.com/v1/chat/completions';

  constructor(apiKey?: string, model?: string) {
    const key = apiKey || process.env.OPENAI_API_KEY;
    if (!key) {
      throw new Error('OPENAI_API_KEY is required for OpenAITranslator');
    }
    this.apiKey = key;
    this.model = model || process.env.OPENAI_TRANSLATE_MODEL || 'gpt-4o-mini';
  }

  async translate(text: string, sourceLanguage: string): Promise<TranslationResult> {
    if (!text.trim()) {
      return { originalText: text, englishText: text, sourceLanguage };
    }

    // Already English (or English-only Whisper detection) - skip the API call
    if (sourceLanguage === 'en') {
      return { originalText: text, englishText: text, sourceLanguage };
    }

    const res = await fetch(this.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0,
        messages: [
          {
            role: 'system',
            content:
              'You are a translator. Translate the user message into natural English. ' +
              'The input may be Hindi, Hindi-English code-mixed (Hinglish), or any other language. ' +
              'Preserve the speaker\'s tone and meaning. Reply with ONLY the English translation, ' +
              'no quotes, no commentary, no labels.',
          },
          { role: 'user', content: text },
        ],
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Translator ${res.status}: ${errBody.slice(0, 200)}`);
    }

    const body = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };

    const englishText = (body.choices?.[0]?.message?.content || '').trim() || text;

    return { originalText: text, englishText, sourceLanguage };
  }
}
