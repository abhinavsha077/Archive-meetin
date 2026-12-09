// ─── ArcNotesAi Shared Utilities ────────────────────────────

import { MeetingPlatform, type MeetingPlatformType } from './constants';

/**
 * Detect the meeting platform from a URL.
 * Returns the platform type or null if unrecognized.
 */
export function detectPlatformFromUrl(url: string): MeetingPlatformType | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();

    // Google Meet
    if (host === 'meet.google.com' || host.endsWith('.meet.google.com')) {
      return MeetingPlatform.GOOGLE_MEET;
    }

    // Zoom
    if (host === 'zoom.us' || host.endsWith('.zoom.us') || host === 'us02web.zoom.us') {
      return MeetingPlatform.ZOOM;
    }

    // Microsoft Teams
    if (host === 'teams.microsoft.com' || host.endsWith('.teams.microsoft.com')) {
      return MeetingPlatform.TEAMS;
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Extract Google Meet code from URL.
 * e.g., https://meet.google.com/abc-defg-hij -> abc-defg-hij
 */
export function extractMeetCode(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== 'meet.google.com') return null;
    const match = parsed.pathname.match(/^\/([a-z]{3}-[a-z]{4}-[a-z]{3})$/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

/**
 * Generate a random share token for meeting pages.
 */
export function generateShareToken(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < 24; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * Format milliseconds to mm:ss timestamp.
 */
export function formatTimestamp(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

/**
 * Format a duration between two dates as human-readable.
 */
export function formatDuration(startMs: number, endMs: number): string {
  const diff = endMs - startMs;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return `${hours}h ${remainingMinutes}m`;
}

/**
 * Validate that a URL looks like a supported meeting link.
 */
export function isValidMeetingUrl(url: string): boolean {
  return detectPlatformFromUrl(url) !== null;
}
