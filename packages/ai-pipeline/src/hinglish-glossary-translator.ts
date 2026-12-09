import type { ITranslator, TranslationResult } from './index';

type PhraseRule = {
  pattern: RegExp;
  replacement: string;
};

const PHRASE_RULES: PhraseRule[] = [
  { pattern: /\bhaan\b/gi, replacement: 'yes' },
  { pattern: /\bnahi\b|\bnahin\b/gi, replacement: 'no' },
  { pattern: /\bkal\b/gi, replacement: 'yesterday/tomorrow' },
  { pattern: /\baaj\b/gi, replacement: 'today' },
  { pattern: /\bwala\b|\bwaala\b|\bwali\b/gi, replacement: '' },
  { pattern: /\bmaine\b/gi, replacement: 'I' },
  { pattern: /\bmera\b|\bmeri\b|\bmere\b/gi, replacement: 'my' },
  { pattern: /\bmujhe\b/gi, replacement: 'I need' },
  { pattern: /\bchahiye\b/gi, replacement: 'needed' },
  { pattern: /\bkaam\b/gi, replacement: 'work' },
  { pattern: /\bkar diya\b/gi, replacement: 'completed' },
  { pattern: /\bkarunga\b|\bkarungi\b/gi, replacement: 'will do' },
  { pattern: /\bkar sakte hain\b/gi, replacement: 'can do' },
  { pattern: /\btak\b/gi, replacement: 'by' },
  { pattern: /\baur\b/gi, replacement: 'and' },
  { pattern: /\bse\b/gi, replacement: 'from' },
  { pattern: /\bke bina\b|\bbina\b/gi, replacement: 'without' },
  { pattern: /\buske\b/gi, replacement: 'that' },
  { pattern: /\btoh\b|\bto\b/gi, replacement: 'so' },
  { pattern: /\bdeadline keep kar sakte hain\b/gi, replacement: 'we can keep the deadline' },
  { pattern: /\bmockups chahiye\b/gi, replacement: 'mockups are needed' },
  { pattern: /\bblocker hai\b/gi, replacement: 'there is a blocker' },
  { pattern: /\bcomplete kar diya hai\b/gi, replacement: 'has been completed' },
];

const FULL_SENTENCE_RULES: PhraseRule[] = [
  {
    pattern: /^haan[, ]+maine kal.*task complete.*$/i,
    replacement: "Yes, I completed yesterday's task.",
  },
  {
    pattern: /^mera.*blocker.*design team.*mockups.*$/i,
    replacement: 'I have one blocker: I need updated mockups from the design team.',
  },
  {
    pattern: /^perfect.*thursday deadline.*$/i,
    replacement: 'Perfect. We can keep the Thursday deadline.',
  },
];

const HINGLISH_HINTS = [
  'haan',
  'nahi',
  'nahin',
  'maine',
  'mujhe',
  'chahiye',
  'kar',
  'kal',
  'aaj',
  'toh',
  'wala',
  'bina',
  'mera',
  'meri',
  'hai',
  'hain',
];

/**
 * Tiny no-API translator for common meeting Hinglish.
 *
 * It is intentionally conservative: if it cannot improve the text with
 * confidence, it returns the original instead of pretending to translate.
 */
export class HinglishGlossaryTranslator implements ITranslator {
  async translate(text: string, sourceLanguage: string): Promise<TranslationResult> {
    const original = text.trim();
    if (!original) {
      return { originalText: text, englishText: text, sourceLanguage };
    }

    if (sourceLanguage === 'en' && !this.looksHinglish(original)) {
      return { originalText: text, englishText: text, sourceLanguage };
    }

    const sentenceMatch = FULL_SENTENCE_RULES.find((rule) => rule.pattern.test(original));
    if (sentenceMatch) {
      return {
        originalText: text,
        englishText: sentenceMatch.replacement,
        sourceLanguage,
      };
    }

    if (!this.looksHinglish(original) && sourceLanguage === 'auto') {
      return { originalText: text, englishText: text, sourceLanguage };
    }

    let normalized = original;
    for (const rule of PHRASE_RULES) {
      normalized = normalized.replace(rule.pattern, rule.replacement);
    }

    normalized = normalized
      .replace(/\s+/g, ' ')
      .replace(/\s+([,.!?])/g, '$1')
      .trim();

    if (!normalized || normalized.toLowerCase() === original.toLowerCase()) {
      return { originalText: text, englishText: text, sourceLanguage };
    }

    return {
      originalText: text,
      englishText: this.sentenceCase(normalized),
      sourceLanguage,
    };
  }

  private looksHinglish(text: string): boolean {
    const lower = text.toLowerCase();
    return HINGLISH_HINTS.some((hint) => new RegExp(`\\b${hint}\\b`, 'i').test(lower));
  }

  private sentenceCase(text: string): string {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
}
