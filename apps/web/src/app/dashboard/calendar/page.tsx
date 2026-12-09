'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { calendarApi, meetingsApi, type CalendarEvent } from '@/lib/api';

function formatEventTime(startAt: string, endAt: string) {
  const start = new Date(startAt);
  const end = new Date(endAt);
  const timeOpts: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit', hour12: true };
  return `${start.toLocaleTimeString('en-US', timeOpts)} – ${end.toLocaleTimeString('en-US', timeOpts)}`;
}

function formatEventDate(startAt: string) {
  const d = new Date(startAt);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const isTomorrow = d.toDateString() === tomorrow.toDateString();

  if (isToday) return 'Today';
  if (isTomorrow) return 'Tomorrow';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function groupByDate(events: CalendarEvent[]) {
  const groups: Record<string, CalendarEvent[]> = {};
  for (const ev of events) {
    const key = new Date(ev.startAt).toDateString();
    if (!groups[key]) groups[key] = [];
    groups[key].push(ev);
  }
  return groups;
}

export default function CalendarPage() {
  const router = useRouter();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notConnected, setNotConnected] = useState(false);

  useEffect(() => {
    calendarApi.events()
      .then(setEvents)
      .catch((err: Error) => {
        if (err.message.includes('401') || err.message.includes('not connected')) {
          setNotConnected(true);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleSync() {
    setSyncing(true);
    setError('');
    try {
      await calendarApi.sync();
      const evs = await calendarApi.events();
      setEvents(evs);
      setNotConnected(false);
    } catch (err: any) {
      setError(err?.message || 'Sync failed. Make sure your Google Calendar is connected.');
    } finally {
      setSyncing(false);
    }
  }

  async function handleStartNotes(ev: CalendarEvent) {
    if (!ev.meetingUrl) return;
    setJoiningId(ev.id);
    try {
      const meeting = await meetingsApi.createFromLink({
        meetingUrl: ev.meetingUrl,
        title: ev.title,
      });
      router.push(`/dashboard/meetings/${meeting.id}`);
    } catch (err: any) {
      setError(err?.message || 'Failed to create meeting.');
      setJoiningId(null);
    }
  }

  const groups = groupByDate(events);
  const dateKeys = Object.keys(groups);

  return (
    <div className="animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-heading font-bold text-white">Calendar</h1>
          <p className="text-sm text-slate-500 mt-1">Upcoming meetings from your Google Calendar</p>
        </div>
        <button className="btn-secondary text-sm" onClick={handleSync} disabled={syncing}>
          {syncing ? (
            <>
              <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Syncing...
            </>
          ) : (
            <>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" />
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
              </svg>
              Sync Calendar
            </>
          )}
        </button>
      </div>

      {error && (
        <div className="glass-card p-4 mb-6 border-red-500/10 flex items-center gap-3 text-sm text-red-400">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
          {error}
        </div>
      )}

      {loading && (
        <div className="text-center py-16 text-slate-500 text-sm">Loading calendar...</div>
      )}

      {!loading && notConnected && (
        <div className="glass-card p-10 text-center max-w-md mx-auto mt-8">
          <div className="w-14 h-14 rounded-2xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center mx-auto mb-4">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#818cf8" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
            </svg>
          </div>
          <h2 className="text-lg font-heading font-semibold text-white mb-2">Connect Google Calendar</h2>
          <p className="text-sm text-slate-500 mb-6">Sync your calendar to see upcoming meetings and start capturing notes automatically.</p>
          <a href="http://localhost:4000/auth/google/start" className="btn-primary text-sm inline-flex items-center gap-2">
            <svg width="16" height="16" viewBox="0 0 24 24">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
            </svg>
            Connect with Google
          </a>
        </div>
      )}

      {!loading && !notConnected && events.length === 0 && (
        <div className="glass-card p-10 text-center">
          <p className="text-slate-500 text-sm mb-3">No upcoming meetings with Meet links found.</p>
          <button className="text-brand-400 text-sm hover:text-brand-300" onClick={handleSync}>
            Sync now &gt;
          </button>
        </div>
      )}

      {!loading && !notConnected && dateKeys.length > 0 && (
        <div className="space-y-8">
          {dateKeys.map((key) => (
            <section key={key}>
              <h2 className="text-sm font-semibold text-slate-400 mb-3 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-brand-400" />
                {formatEventDate(groups[key][0].startAt)}
              </h2>
              <div className="space-y-3">
                {groups[key].map((ev) => (
                  <div key={ev.id} className="glass-card p-4 flex items-center gap-4">
                    {/* Time */}
                    <div className="w-24 flex-shrink-0 text-xs text-slate-500 font-mono">
                      {formatEventTime(ev.startAt, ev.endAt)}
                    </div>

                    {/* Platform icon */}
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center flex-shrink-0">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                        <path d="M15.5 10.5V7.5C15.5 6.94772 15.0523 6.5 14.5 6.5H5.5C4.94772 6.5 4.5 6.94772 4.5 7.5V16.5C4.5 17.0523 4.94772 17.5 5.5 17.5H14.5C15.0523 17.5 15.5 17.0523 15.5 16.5V13.5L19.5 16.5V7.5L15.5 10.5Z" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white truncate">{ev.title}</p>
                      {ev.meetingUrl && (
                        <p className="text-xs text-slate-500 truncate mt-0.5">{ev.meetingUrl}</p>
                      )}
                    </div>

                    {/* CTA */}
                    {ev.meetingUrl ? (
                      <button
                        className="btn-primary text-xs px-4 py-2 flex-shrink-0"
                        onClick={() => handleStartNotes(ev)}
                        disabled={joiningId === ev.id}
                      >
                        {joiningId === ev.id ? 'Adding...' : 'Start Notes'}
                      </button>
                    ) : (
                      <span className="text-xs text-slate-600 flex-shrink-0">No meeting link</span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
