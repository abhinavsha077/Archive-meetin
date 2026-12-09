import type { ISummarizer, SummaryResult, ActionItemResult, FollowUpEmailResult } from './index';

type SegmentInput = { speakerLabel: string; englishText: string; startMs: number; id?: string };

const BLOCKER_RE = /\b(blocker|blocked|blocking|stuck|issue|risk|waiting|missing|cannot|can't|need .*before)\b/i;
const DECISION_RE = /\b(decided|decision|agreed|approved|confirmed|we will|let's|lets)\b/i;
const ACTION_RE = /\b(action|todo|to do|follow up|need to|needs to|will|please|assign|owner|by\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow))\b/i;
const DUE_RE = /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|next week)\b/i;

/**
 * Lightweight local summarizer.
 *
 * It is intentionally extractive: it uses the actual transcript text and
 * simple meeting-language heuristics. That keeps the local MVP useful without
 * pretending to run a large model.
 */
export class LocalExtractiveSummarizer implements ISummarizer {
  async summarize(
    segments: { speakerLabel: string; englishText: string; startMs: number }[],
  ): Promise<SummaryResult> {
    const lines = cleanSegments(segments);
    const sentences = splitSentences(lines.map((s) => s.englishText).join(' '));

    const blockers = unique(
      lines
        .filter((s) => BLOCKER_RE.test(s.englishText))
        .map((s) => concise(s.englishText)),
    ).slice(0, 6);

    const decisions = unique(
      lines
        .filter((s) => DECISION_RE.test(s.englishText))
        .map((s) => concise(s.englishText)),
    ).slice(0, 6);

    const nextSteps = unique(
      lines
        .filter((s) => ACTION_RE.test(s.englishText))
        .map((s) => concise(s.englishText)),
    ).slice(0, 8);

    const keyTakeaways = unique([
      ...sentences.filter((s) => BLOCKER_RE.test(s)).slice(0, 2),
      ...sentences.filter((s) => ACTION_RE.test(s)).slice(0, 2),
      ...sentences.filter((s) => !BLOCKER_RE.test(s) && !ACTION_RE.test(s)).slice(0, 4),
    ]).slice(0, 6);

    const abstractText = buildAbstract(sentences, lines.length);

    return {
      abstractText,
      keyTakeaways: keyTakeaways.length ? keyTakeaways : ['Transcript captured; review the transcript for details.'],
      decisions,
      blockers,
      nextSteps,
    };
  }

  async extractActionItems(
    segments: { speakerLabel: string; englishText: string; startMs: number; id: string }[],
  ): Promise<ActionItemResult[]> {
    return cleanSegments(segments)
      .filter((s) => ACTION_RE.test(s.englishText))
      .slice(0, 12)
      .map((s) => ({
        title: actionTitle(s.englishText),
        ownerName: s.speakerLabel || undefined,
        dueDate: s.englishText.match(DUE_RE)?.[0],
        confidence: 0.65,
        sourceSegmentIds: s.id ? [s.id] : [],
      }));
  }

  async generateFollowUpEmail(
    summary: SummaryResult,
    meetingTitle: string,
  ): Promise<FollowUpEmailResult> {
    const nextSteps = summary.nextSteps.length
      ? summary.nextSteps.map((s) => `- ${s}`).join('\n')
      : '- Review the transcript and confirm next actions.';

    const blockers = summary.blockers.length
      ? summary.blockers.map((b) => `- ${b}`).join('\n')
      : '- None captured.';

    return {
      subject: `Follow-up: ${meetingTitle}`,
      body: `Hi team,\n\nHere is the local summary from our meeting:\n\n${summary.abstractText}\n\nNext steps:\n${nextSteps}\n\nBlockers:\n${blockers}\n\nPlease reply with any corrections or missing owners.\n\nBest regards`,
    };
  }
}

// Backward-compatible export for older imports in placeholder/demo code.
export const MockSummarizer = LocalExtractiveSummarizer;

function cleanSegments<T extends SegmentInput>(segments: T[]): T[] {
  return segments
    .map((s) => ({ ...s, englishText: normalizeWhitespace(s.englishText || '') }))
    .filter((s) => s.englishText.length > 0);
}

function splitSentences(text: string): string[] {
  return normalizeWhitespace(text)
    .split(/(?<=[.!?])\s+|\n+/)
    .map(concise)
    .filter((s) => s.length >= 8);
}

function buildAbstract(sentences: string[], segmentCount: number): string {
  if (!sentences.length) {
    return 'Transcript captured, but there was not enough text to generate a useful local summary.';
  }

  const selected = sentences.slice(0, Math.min(3, sentences.length)).join(' ');
  return `${selected} (${segmentCount} transcript segment${segmentCount === 1 ? '' : 's'} captured.)`;
}

function actionTitle(text: string): string {
  return concise(text)
    .replace(/^(please\s+|we\s+need\s+to\s+|need\s+to\s+)/i, '')
    .replace(/\.$/, '');
}

function concise(text: string): string {
  const normalized = normalizeWhitespace(text);
  if (normalized.length <= 180) return normalized;
  return `${normalized.slice(0, 177).trim()}...`;
}

function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const key = value.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}
