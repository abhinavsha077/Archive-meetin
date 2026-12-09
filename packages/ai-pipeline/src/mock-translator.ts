import type { ITranslator, TranslationResult } from './index';

/**
 * Mock translator for development.
 * Provides hardcoded translations for known Hindi/Hinglish phrases.
 */
export class MockTranslator implements ITranslator {
  private translations: Record<string, string> = {
    'Haan, maine kal wala task complete kar diya hai, aur aaj main new feature pe kaam karunga.':
      'Yes, I completed yesterday\'s task, and today I will work on the new feature.',
    'Mera ek blocker hai - design team se mujhe updated mockups chahiye, bina uske frontend nahi ban payega.':
      'I have one blocker - I need updated mockups from the design team, without those the frontend cannot be built.',
  };

  async translate(text: string, sourceLanguage: string): Promise<TranslationResult> {
    await new Promise((resolve) => setTimeout(resolve, 200));

    // If already English, return as-is
    if (sourceLanguage === 'en') {
      return {
        originalText: text,
        englishText: text,
        sourceLanguage,
      };
    }

    return {
      originalText: text,
      englishText: this.translations[text] || text,
      sourceLanguage,
    };
  }
}
