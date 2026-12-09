// ─── Google Meet Platform Adapter ───────────────────────────
// Isolated module for all Google Meet-specific logic.
// Extension content scripts and agent service use this adapter.

import { extractMeetCode } from '@arcnotesai/shared';

/** Detect if a URL belongs to Google Meet */
export function isGoogleMeetUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname === 'meet.google.com' && /^\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(parsed.pathname);
  } catch {
    return false;
  }
}

/** Extract meeting code from a Google Meet URL */
export function getMeetCode(url: string): string | null {
  return extractMeetCode(url);
}

/** DOM selectors for Google Meet - isolated here so they're easy to patch */
export const MEET_SELECTORS = {
  // These selectors may change when Google updates Meet.
  // Keep them centralized here for easy maintenance.
  meetingTitle: '[data-meeting-title]',
  participantList: '[data-participant-id]',
  participantName: '[data-self-name]',
  captionContainer: '.a4cQT',
  captionText: '.CNusmb',
  joinButton: '[data-idom-class="nGB6Mc"]',
  muteButton: '[data-is-muted]',
} as const;

/** Meeting metadata that can be extracted from the Meet DOM */
export interface GoogleMeetMetadata {
  meetingCode: string;
  title?: string;
  participantNames: string[];
  isRecording: boolean;
  isCaptionsOn: boolean;
}

/**
 * Platform adapter interface.
 * Each platform (Meet, Zoom, Teams) implements this.
 */
export interface IPlatformAdapter {
  /** Check if the current page is a meeting */
  isMeetingPage(url: string): boolean;

  /** Extract metadata from the meeting DOM */
  extractMetadata(): GoogleMeetMetadata | null;

  /** Get participant names currently visible */
  getParticipantNames(): string[];
}
