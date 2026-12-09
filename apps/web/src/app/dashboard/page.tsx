'use client';

import { useState, useEffect } from 'react';
import { MeetingCard } from '@/components/meeting-card';
import { PasteLinkModal } from '@/components/paste-link-modal';
import { meetingsApi, type Meeting } from '@/lib/api';

function toCardMeeting(m: Meeting) {
  return {
    id: m.id,
    title: m.title,
    platform: m.platform as 'google_meet' | 'zoom',
    status: m.status as 'upcoming' | 'active' | 'joining' | 'processing' | 'completed' | 'failed',
    scheduledStartAt: m.scheduledStartAt,
    actualStartAt: m.actualStartAt,
    actualEndAt: m.actualEndAt,
    participantCount: m._count?.participants ?? 0,
    hasSummary: (m.summaries?.length ?? 0) > 0 || m.summaryStatus === 'completed',
  };
}

export default function MeetingsPage() {
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [upcoming, setUpcoming] = useState<Meeting[]>([]);
  const [recent, setRecent] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);

  const [live, setLive] = useState<Meeting[]>([]);

  useEffect(() => {
    async function load() {
      try {
        const all = await meetingsApi.list({ limit: 50 });
        setLive(all.filter((m) => m.status === 'active'));
        setUpcoming(all.filter((m) => ['upcoming', 'joining'].includes(m.status)));
        setRecent(all.filter((m) => ['completed', 'processing', 'failed'].includes(m.status)));
      } catch (err) {
        console.error('Failed to load meetings:', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  useEffect(() => {
    const handler = () => setShowPasteModal(true);
    window.addEventListener('open-paste-link-modal', handler);
    return () => window.removeEventListener('open-paste-link-modal', handler);
  }, []);

  return (
    <>
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-heading font-bold text-white">Meetings</h1>
          <p className="text-sm text-slate-500 mt-1">Your upcoming and recent meeting notes</p>
        </div>
        <button
          id="paste-link-btn"
          className="btn-primary text-sm"
          onClick={() => setShowPasteModal(true)}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </svg>
          Paste Meeting Link
        </button>
      </div>

      {/* Stats Bar */}
      <div className="grid grid-cols-4 gap-4 mb-8">
        {(() => {
          const completed = recent.filter((m) => m.status === 'completed').length;
          const processing = recent.filter((m) => m.status === 'processing').length;
          return [
            { label: 'Live', value: String(live.length), color: 'text-emerald-400' },
            { label: 'Upcoming', value: String(upcoming.length), color: 'text-brand-400' },
            { label: 'Completed', value: String(completed), color: 'text-purple-400' },
            { label: 'Processing', value: String(processing), color: 'text-amber-400' },
          ];
        })().map((stat) => (
          <div key={stat.label} className="glass-card p-4">
            <div className={`text-2xl font-bold font-heading ${stat.color}`}>{stat.value}</div>
            <div className="text-xs text-slate-500 mt-1">{stat.label}</div>
          </div>
        ))}
      </div>

      {loading && (
        <div className="text-center py-16 text-slate-500 text-sm">Loading meetings...</div>
      )}

      {!loading && (
        <>
          {/* Live Meetings */}
          {live.length > 0 && (
            <section className="mb-10">
              <div className="flex items-center gap-3 mb-4">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <h2 className="text-lg font-heading font-semibold text-white">Live</h2>
                <span className="text-xs text-slate-500">({live.length})</span>
              </div>
              <div className="grid gap-3">
                {live.map((meeting, i) => (
                  <div key={meeting.id} className="animate-slide-up" style={{ animationDelay: `${i * 100}ms` }}>
                    <MeetingCard meeting={toCardMeeting(meeting)} />
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Upcoming Meetings */}
          <section className="mb-10">
            <div className="flex items-center gap-3 mb-4">
              <div className="status-active" />
              <h2 className="text-lg font-heading font-semibold text-white">Upcoming</h2>
              <span className="text-xs text-slate-500">({upcoming.length})</span>
            </div>
            {upcoming.length === 0 ? (
              <div className="glass-card p-8 text-center text-slate-500 text-sm">
                No upcoming meetings. Paste a meeting link to get started.
              </div>
            ) : (
              <div className="grid gap-3">
                {upcoming.map((meeting, i) => (
                  <div key={meeting.id} className="animate-slide-up" style={{ animationDelay: `${i * 100}ms` }}>
                    <MeetingCard meeting={toCardMeeting(meeting)} />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recent Meetings */}
          <section>
            <div className="flex items-center gap-3 mb-4">
              <h2 className="text-lg font-heading font-semibold text-white">Recent</h2>
              <span className="text-xs text-slate-500">({recent.length})</span>
            </div>
            {recent.length === 0 ? (
              <div className="glass-card p-8 text-center text-slate-500 text-sm">
                No past meetings yet.
              </div>
            ) : (
              <div className="grid gap-3">
                {recent.map((meeting, i) => (
                  <div key={meeting.id} className="animate-slide-up" style={{ animationDelay: `${i * 100}ms` }}>
                    <MeetingCard meeting={toCardMeeting(meeting)} />
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Paste Link Modal */}
      <PasteLinkModal
        isOpen={showPasteModal}
        onClose={() => {
          setShowPasteModal(false);
          meetingsApi.list({ limit: 50 }).then((all) => {
            setLive(all.filter((m) => m.status === 'active'));
            setUpcoming(all.filter((m) => ['upcoming', 'joining'].includes(m.status)));
            setRecent(all.filter((m) => ['completed', 'processing', 'failed'].includes(m.status)));
          }).catch(() => {});
        }}
      />
    </>
  );
}
