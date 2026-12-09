const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  });
  if (!res.ok) {
    // Try to surface the server-side error message instead of a bare status
    let detail = '';
    try {
      const body = await res.clone().json() as any;
      detail = body?.message || body?.error || '';
    } catch {
      detail = await res.text().catch(() => '');
    }
    const msg = detail
      ? `${detail} (${res.status})`
      : `API ${path} failed: ${res.status}`;
    throw new Error(msg);
  }
  return res.json();
}

// --- Types ---------------------------------------------------

export interface Meeting {
  id: string;
  title: string;
  platform: string;
  status: string;
  joinMode: string;
  meetingUrl?: string;
  scheduledStartAt?: string;
  actualStartAt?: string;
  actualEndAt?: string;
  summaryStatus: string;
  shareToken?: string;
  _count?: { participants: number; segments: number; actionItems: number };
  summaries?: MeetingSummary[];
  participants?: Participant[];
  segments?: TranscriptSegment[];
  actionItems?: ActionItem[];
  matchType?: string;
  snippets?: { text: string; startMs: number; speakerLabel: string }[];
}

export interface Participant {
  id: string;
  displayName: string;
  isHost: boolean;
  isAgent: boolean;
}

export interface TranscriptSegment {
  id: string;
  speakerLabel: string;
  startMs: number;
  endMs: number;
  originalLanguage: string;
  originalText: string;
  englishText: string;
  confidence: number;
  tags: string[];
  source?: string;
  speakerOrigin?: string;
  segmentKey?: string;
  state?: string;
}

export interface MeetingSummary {
  id: string;
  abstractText: string;
  keyTakeaways: string[];
  decisions: string[];
  blockers: string[];
  nextSteps: string[];
  generatedAt: string;
}

export interface ActionItem {
  id: string;
  title: string;
  ownerName?: string;
  dueDate?: string;
  status: string;
  confidence: number;
}

export interface AskAiResult {
  answer: string;
  sources: { id: string; speakerLabel: string; startMs: number; englishText: string }[];
}

export interface UserSettings {
  defaultLanguage?: string;
  retentionDays?: number;
  botDisplayName?: string;
  glossary?: { term: string; definition: string }[];
  defaultTemplate?: string;
}

// --- Meetings ------------------------------------------------

export const meetingsApi = {
  list: (params?: { status?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.limit) qs.set('limit', String(params.limit));
    return apiFetch<Meeting[]>(`/meetings?${qs}`);
  },

  get: (id: string) => apiFetch<Meeting>(`/meetings/${id}`),

  createFromLink: (body: { meetingUrl: string; title?: string }) =>
    apiFetch<Meeting>('/meetings/from-link', { method: 'POST', body: JSON.stringify(body) }),

  generateSummary: (id: string) =>
    apiFetch<MeetingSummary>(`/meetings/${id}/generate-summary`, { method: 'POST' }),

  regenerateSummary: (id: string) =>
    apiFetch<MeetingSummary>(`/meetings/${id}/regenerate-summary`, { method: 'POST' }),

  update: (id: string, body: { title?: string; scheduledStartAt?: string }) =>
    apiFetch<Meeting>(`/meetings/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),

  delete: (id: string) =>
    apiFetch<{ deleted: boolean }>(`/meetings/${id}`, { method: 'DELETE' }),

  generateFollowUpEmail: (id: string) =>
    apiFetch<{ subject: string; body: string }>(`/meetings/${id}/generate-followup-email`, { method: 'POST' }),

  export: (id: string) =>
    apiFetch<{ format: string; content: string }>(`/meetings/${id}/export`, { method: 'POST' }),

  search: (q: string) =>
    apiFetch<Meeting[]>(`/meetings/search?q=${encodeURIComponent(q)}`),

  getByShareToken: (token: string) =>
    apiFetch<Meeting>(`/share/${token}`),

  ask: (id: string, question: string) =>
    apiFetch<AskAiResult>(`/meetings/${id}/ask`, { method: 'POST', body: JSON.stringify({ question }) }),

  updateActionItem: (meetingId: string, itemId: string, body: { status?: string; title?: string; ownerName?: string }) =>
    apiFetch<ActionItem>(`/meetings/${meetingId}/action-items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  renameSpeaker: (meetingId: string, oldLabel: string, newLabel: string) =>
    apiFetch<{ updated: number }>(`/meetings/${meetingId}/transcript/speaker`, {
      method: 'PATCH',
      body: JSON.stringify({ oldLabel, newLabel }),
    }),

  triggerJoin: (meetingId: string) =>
    apiFetch<{ success: boolean; status: string; jobId: string }>(`/meetings/${meetingId}/join`, { method: 'POST' }),

  getJoinJob: (meetingId: string) =>
    apiFetch<JoinJob | null>(`/meetings/${meetingId}/join-job`),
};

export interface JoinJob {
  id: string;
  meetingId: string;
  status: string;
  scheduledFor: string;
  startedAt?: string;
  completedAt?: string;
  errorMessage?: string;
}

// --- Calendar ------------------------------------------------

export interface CalendarEvent {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  meetingUrl?: string;
  platform?: string;
  provider: string;
}

export const calendarApi = {
  sync: () => apiFetch<{ synced: number }>('/calendar/sync', { method: 'POST' }),
  events: () => apiFetch<CalendarEvent[]>('/calendar/events'),
  registerWebhook: () => apiFetch<{ reused: boolean; channelId: string }>('/calendar/webhook/register', { method: 'POST' }),
};

// --- Auth + Settings ------------------------------------------

export interface AuthMe {
  user: { id: string; email: string; name: string; avatarUrl?: string } | null;
}

export const authApi = {
  me: () => apiFetch<AuthMe>('/auth/me'),
  getSettings: () => apiFetch<{ settings: UserSettings }>('/auth/me/settings'),
  updateSettings: (patch: Partial<UserSettings>) =>
    apiFetch<{ settings: UserSettings }>('/auth/me/settings', { method: 'PATCH', body: JSON.stringify(patch) }),
  disconnectGoogle: () =>
    apiFetch<{ disconnected: boolean }>('/auth/google/disconnect', { method: 'POST' }),
};

// --- Transcripts ---------------------------------------------

export const transcriptsApi = {
  getSegments: (meetingId: string) =>
    apiFetch<TranscriptSegment[]>(`/meetings/${meetingId}/transcript`),
};

export { API_URL };
