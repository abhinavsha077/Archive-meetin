'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { meetingsApi, type Meeting, type MeetingSummary, type TranscriptSegment, type ActionItem } from '@/lib/api';

function formatTime(ms: number) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;
}

export default function SharePage() {
  const { token } = useParams<{ token: string }>();
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [activeTab, setActiveTab] = useState<'summary' | 'transcript'>('summary');
  const [showOriginal, setShowOriginal] = useState(false);

  useEffect(() => {
    meetingsApi.getByShareToken(token)
      .then(setMeeting)
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-0 flex items-center justify-center text-slate-500 text-sm">
        Loading...
      </div>
    );
  }

  if (notFound || !meeting) {
    return (
      <div className="min-h-screen bg-surface-0 flex flex-col items-center justify-center gap-4 text-center px-4">
        <div className="text-4xl">Private</div>
        <h1 className="text-xl font-heading font-bold text-white">Meeting not found</h1>
        <p className="text-slate-500 text-sm">This link may have expired or the meeting doesn't exist.</p>
      </div>
    );
  }

  const summary = meeting.summaries?.[0] as unknown as MeetingSummary | undefined;
  const segments = (meeting.segments || []) as TranscriptSegment[];
  const actionItems = (meeting.actionItems || []) as ActionItem[];

  return (
    <div className="min-h-screen bg-surface-0">
      {/* Ambient Background */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-15%] right-[-5%] w-[500px] h-[500px] bg-brand-600/[0.06] rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] left-[10%] w-[400px] h-[400px] bg-purple-600/[0.04] rounded-full blur-[100px]" />
      </div>

      <div className="relative z-10 max-w-4xl mx-auto px-6 py-10">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-brand-500 to-purple-500 flex items-center justify-center flex-shrink-0">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5z" /><path d="M2 17l10 5 10-5" /><path d="M2 12l10 5 10-5" />
              </svg>
            </div>
            <span className="text-base font-heading font-semibold text-white">ArcNotesAi</span>
          </div>
          <span className="text-xs text-slate-500 px-3 py-1 rounded-full bg-surface-2 border border-white/[0.06]">
            Shared Meeting
          </span>
        </div>

        {/* Meeting Title */}
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                <path d="M15.5 10.5V7.5C15.5 6.94772 15.0523 6.5 14.5 6.5H5.5C4.94772 6.5 4.5 6.94772 4.5 7.5V16.5C4.5 17.0523 4.94772 17.5 5.5 17.5H14.5C15.0523 17.5 15.5 17.0523 15.5 16.5V13.5L19.5 16.5V7.5L15.5 10.5Z" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <span className="text-xs text-slate-500 capitalize">{meeting.platform.replace('_', ' ')}</span>
          </div>
          <h1 className="text-2xl font-heading font-bold text-white mb-1">{meeting.title}</h1>
          {meeting.scheduledStartAt && (
            <p className="text-sm text-slate-500">
              {new Date(meeting.scheduledStartAt).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
              {' '}- {meeting._count?.participants ?? meeting.participants?.length ?? 0} participants
            </p>
          )}
        </div>

        <div className="grid grid-cols-[1fr_280px] gap-6">
          {/* Left: Tabs */}
          <div>
            <div className="flex items-center gap-1 border-b border-white/[0.06] mb-6">
              {[
                { key: 'summary' as const, label: 'Summary' },
                { key: 'transcript' as const, label: `Transcript${segments.length ? ` (${segments.length})` : ''}` },
              ].map((tab) => (
                <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                  className={activeTab === tab.key ? 'tab-button-active' : 'tab-button'}>
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === 'summary' && (
              <div className="space-y-5 animate-fade-in">
                {!summary ? (
                  <div className="glass-card p-8 text-center text-slate-500 text-sm">No summary available for this meeting.</div>
                ) : (
                  <>
                    <div className="glass-card p-5">
                      <h3 className="text-sm font-semibold text-slate-300 mb-3">Overview</h3>
                      <p className="text-sm text-slate-400 leading-relaxed">{summary.abstractText}</p>
                    </div>

                    {(summary.keyTakeaways || []).length > 0 && (
                      <div className="glass-card p-5">
                        <h3 className="text-sm font-semibold text-slate-300 mb-3">Key Takeaways</h3>
                        <ul className="space-y-2">
                          {(summary.keyTakeaways || []).map((item, i) => (
                            <li key={i} className="flex items-start gap-2 text-sm text-slate-400">
                              <span className="w-5 h-5 rounded-md bg-brand-500/15 text-brand-400 flex items-center justify-center text-[10px] font-bold flex-shrink-0 mt-0.5">{i + 1}</span>
                              {item}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {(summary.decisions || []).length > 0 && (
                      <div className="glass-card p-5">
                        <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-brand-400" />Decisions
                        </h3>
                        <ul className="space-y-2">
                          {(summary.decisions || []).map((d, i) => (
                            <li key={i} className="text-sm text-slate-400 flex items-start gap-2">
                              <span className="text-brand-400 mt-1">{'>'}</span>{d}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {(summary.blockers || []).length > 0 && (
                      <div className="glass-card p-5">
                        <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-red-400" />Blockers
                        </h3>
                        <ul className="space-y-2">
                          {(summary.blockers || []).map((b, i) => (
                            <li key={i} className="text-sm text-slate-400 flex items-start gap-2">
                              <span className="text-red-400 mt-1">!</span>{b}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {activeTab === 'transcript' && (
              <div className="animate-fade-in">
                <div className="flex items-center gap-3 mb-4">
                  <button onClick={() => setShowOriginal(false)}
                    className={`text-xs font-medium px-3 py-1.5 rounded-lg transition-all ${!showOriginal ? 'bg-brand-500/15 text-brand-300' : 'text-slate-500 hover:text-slate-300'}`}>
                    English
                  </button>
                  <button onClick={() => setShowOriginal(true)}
                    className={`text-xs font-medium px-3 py-1.5 rounded-lg transition-all ${showOriginal ? 'bg-brand-500/15 text-brand-300' : 'text-slate-500 hover:text-slate-300'}`}>
                    Original
                  </button>
                </div>
                {segments.length === 0 ? (
                  <div className="glass-card p-8 text-center text-slate-500 text-sm">No transcript available.</div>
                ) : (
                  <div className="space-y-1">
                    {segments.map((seg) => (
                      <div key={seg.id} className="glass-card p-4">
                        <div className="flex items-start gap-3">
                          <span className="text-[10px] font-mono text-slate-600 pt-0.5 w-10 flex-shrink-0">{formatTime(seg.startMs)}</span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-xs font-semibold text-slate-300">{seg.speakerLabel}</span>
                              {seg.originalLanguage !== 'en' && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 border border-purple-500/20">{seg.originalLanguage}</span>
                              )}
                            </div>
                            <p className="text-sm text-slate-400 leading-relaxed">
                              {showOriginal ? seg.originalText : seg.englishText}
                            </p>
                            {showOriginal && seg.originalLanguage !== 'en' && (
                              <p className="text-xs text-slate-600 mt-1 italic">{'>'} {seg.englishText}</p>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Rail */}
          <div className="space-y-4">
            {(meeting.participants || []).length > 0 && (
              <div className="glass-card p-4">
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Participants</h3>
                <div className="space-y-2">
                  {(meeting.participants || []).map((p, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-gradient-to-br from-brand-400 to-purple-400 flex items-center justify-center text-[9px] font-bold text-white flex-shrink-0">
                        {p.displayName.charAt(0)}
                      </div>
                      <span className="text-sm text-slate-300 truncate">{p.displayName}</span>
                      {p.isHost && <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">Host</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {actionItems.length > 0 && (
              <div className="glass-card p-4">
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
                  Action Items ({actionItems.length})
                </h3>
                <div className="space-y-3">
                  {actionItems.map((item) => (
                    <div key={item.id} className="flex items-start gap-2">
                      <div className="mt-1 w-3.5 h-3.5 rounded border border-slate-600 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-slate-300 leading-snug">{item.title}</p>
                        {item.ownerName && <p className="text-[11px] text-slate-500 mt-0.5">{item.ownerName}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {summary && (summary.nextSteps || []).length > 0 && (
              <div className="glass-card p-4">
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Next Steps</h3>
                <ul className="space-y-2">
                  {(summary.nextSteps || []).map((step, i) => (
                    <li key={i} className="text-sm text-slate-400 flex items-start gap-2">
                      <span className="text-brand-400 mt-0.5">{'>'}</span>{step}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="mt-12 pt-6 border-t border-white/[0.04] text-center">
          <p className="text-xs text-slate-600">
            Powered by{' '}
            <a href="/" className="text-brand-400 hover:text-brand-300">ArcNotesAi</a>
            {' '}- AI meeting notes for multilingual teams
          </p>
        </div>
      </div>
    </div>
  );
}
