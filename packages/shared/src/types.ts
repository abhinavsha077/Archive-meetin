// ─── ArcNotesAi Shared Types ────────────────────────────────

import type {
  MeetingPlatformType,
  JoinModeType,
  MeetingStatusType,
  NoteTemplateType,
} from './constants';

/** Transcript segment - the core data unit */
export interface TranscriptSegmentData {
  id: string;
  meetingId: string;
  participantId?: string;
  speakerLabel: string;
  startMs: number;
  endMs: number;
  originalLanguage: string;
  originalText: string;
  englishText: string;
  confidence: number;
  tags: string[];
}

/** Meeting summary output */
export interface MeetingSummaryData {
  id: string;
  meetingId: string;
  abstractText: string;
  keyTakeaways: string[];
  decisions: string[];
  blockers: string[];
  nextSteps: string[];
  generatedAt: string;
  version: number;
}

/** Action item from AI extraction */
export interface ActionItemData {
  id: string;
  meetingId: string;
  ownerName?: string;
  title: string;
  description?: string;
  dueDate?: string;
  status: string;
  confidence: number;
  sourceSegmentIds: string[];
}

/** Meeting participant */
export interface ParticipantData {
  id: string;
  meetingId: string;
  displayName: string;
  email?: string;
  joinTime?: string;
  leaveTime?: string;
  isHost: boolean;
  isAgent: boolean;
}

/** Meeting list item for dashboard */
export interface MeetingListItem {
  id: string;
  title: string;
  platform: MeetingPlatformType;
  status: MeetingStatusType;
  scheduledStartAt?: string;
  actualStartAt?: string;
  actualEndAt?: string;
  participantCount: number;
  hasSummary: boolean;
}

/** Meeting detail (full) */
export interface MeetingDetail extends MeetingListItem {
  joinMode: JoinModeType;
  meetingUrl?: string;
  shareToken?: string;
  participants: ParticipantData[];
  segmentCount: number;
  actionItemCount: number;
}

/** Calendar event from synced provider */
export interface CalendarEventData {
  id: string;
  title: string;
  description?: string;
  startAt: string;
  endAt: string;
  meetingUrl?: string;
  platform?: MeetingPlatformType;
  provider: string;
}

/** Create meeting from pasted link */
export interface CreateMeetingFromLinkInput {
  meetingUrl: string;
  title?: string;
  template?: NoteTemplateType;
}

/** WebSocket live events */
export type LiveEvent =
  | { type: 'meeting.status'; data: { meetingId: string; status: MeetingStatusType } }
  | { type: 'participant.joined'; data: ParticipantData }
  | { type: 'participant.left'; data: { participantId: string } }
  | { type: 'transcript.segment'; data: TranscriptSegmentData }
  | { type: 'summary.updated'; data: MeetingSummaryData }
  | { type: 'action_item.created'; data: ActionItemData };

/** Auth user info */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
}

/** JWT payload */
export interface JwtPayload {
  sub: string; // user id
  email: string;
  iat?: number;
  exp?: number;
}
