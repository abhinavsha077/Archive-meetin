// ─── ArcNotesAi Shared Constants ────────────────────────────

export const MeetingPlatform = {
  GOOGLE_MEET: 'google_meet',
  ZOOM: 'zoom',
  TEAMS: 'teams',
} as const;

export type MeetingPlatformType = (typeof MeetingPlatform)[keyof typeof MeetingPlatform];

export const JoinMode = {
  EXTENSION: 'extension',
  AGENT: 'agent',
} as const;

export type JoinModeType = (typeof JoinMode)[keyof typeof JoinMode];

export const JoinSource = {
  CALENDAR: 'calendar',
  PASTED_LINK: 'pasted_link',
  MANUAL: 'manual',
} as const;

export type JoinSourceType = (typeof JoinSource)[keyof typeof JoinSource];

export const MeetingStatus = {
  UPCOMING: 'upcoming',
  JOINING: 'joining',
  ACTIVE: 'active',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
} as const;

export type MeetingStatusType = (typeof MeetingStatus)[keyof typeof MeetingStatus];

export const RecordingStatus = {
  NONE: 'none',
  CAPTURING: 'capturing',
  SAVED: 'saved',
} as const;

export const SummaryStatus = {
  PENDING: 'pending',
  GENERATING: 'generating',
  COMPLETED: 'completed',
  FAILED: 'failed',
} as const;

export const JoinJobStatus = {
  SCHEDULED: 'scheduled',
  LAUNCHING: 'launching',
  JOINING: 'joining',
  WAITING_FOR_ADMIT: 'waiting_for_admit',
  JOINED: 'joined',
  CAPTURING: 'capturing',
  FAILED: 'failed',
  COMPLETED: 'completed',
} as const;

export const ActionItemStatus = {
  OPEN: 'open',
  DONE: 'done',
  DISMISSED: 'dismissed',
} as const;

export const SegmentTag = {
  ACTION_ITEM: 'action_item',
  QUESTION: 'question',
  DECISION: 'decision',
  RISK: 'risk',
  BLOCKER: 'blocker',
  IMPORTANT: 'important',
} as const;

export const CalendarProvider = {
  GOOGLE: 'google',
  OUTLOOK: 'outlook',
} as const;

export const IntegrationType = {
  GOOGLE_OAUTH: 'google_oauth',
  GOOGLE_CALENDAR: 'google_calendar',
  OUTLOOK_CALENDAR: 'outlook_calendar',
} as const;

// Note templates
export const NoteTemplate = {
  GENERAL: 'general',
  SALES: 'sales',
  INTERVIEW: 'interview',
  STANDUP: 'standup',
  CLIENT_SYNC: 'client_sync',
  CUSTOM: 'custom',
} as const;

export type NoteTemplateType = (typeof NoteTemplate)[keyof typeof NoteTemplate];
