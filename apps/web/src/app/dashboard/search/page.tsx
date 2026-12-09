'use client';

import { useState, useRef } from 'react';
import { meetingsApi, type Meeting } from '@/lib/api';
import { MeetingCard } from '@/components/meeting-card';

function toCardMeeting(m: Meeting) {
  return {
    id: m.id,
    title: m.title,
    platform: m.platform as 'google_meet' | 'zoom',
    status: m.status as any,
    scheduledStartAt: m.scheduledStartAt,
    actualStartAt: m.actualStartAt,
    actualEndAt: m.actualEndAt,
    participantCount: m._count?.participants ?? 0,
    hasSummary: (m.summaries?.length ?? 0) > 0,
  };
}

export default function SearchPage() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleChange(val: string) {
    setQuery(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!val.trim()) {
      setResults([]);
      setHasSearched(false);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      setHasSearched(true);
      try {
        const res = await meetingsApi.search(val.trim());
        setResults(res);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 400);
  }

  return (
    <div className="animate-fade-in">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-heading font-bold text-white">Search</h1>
        <p className="text-sm text-slate-500 mt-1">Search across all your meeting notes and transcripts</p>
      </div>

      {/* Search Input */}
      <div className="relative mb-8 max-w-2xl">
        <svg
          className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"
          width="18" height="18" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
        >
          <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          type="text"
          value={query}
          onChange={(e) => handleChange(e.target.value)}
          placeholder="Search meetings, transcripts, action items..."
          className="input-field w-full pl-11 text-base py-3"
          autoFocus
        />
        {loading && (
          <svg className="absolute right-4 top-1/2 -translate-y-1/2 animate-spin text-slate-500" width="16" height="16" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        )}
      </div>

      {/* Suggested searches */}
      {!hasSearched && (
        <div className="max-w-2xl">
          <p className="text-xs text-slate-500 mb-3">Try searching for:</p>
          <div className="flex flex-wrap gap-2">
            {['standup', 'action items', 'blocker', 'design review', 'Q2'].map((s) => (
              <button key={s} onClick={() => handleChange(s)}
                className="text-xs px-3 py-1.5 rounded-full bg-surface-3 border border-white/[0.06] text-slate-400 hover:text-slate-200 hover:bg-surface-4 transition-all">
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Results */}
      {hasSearched && !loading && (
        <div className="max-w-2xl">
          {results.length === 0 ? (
            <div className="glass-card p-10 text-center">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="mx-auto mb-3 text-slate-600">
                <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <p className="text-slate-500 text-sm">No meetings found for &ldquo;{query}&rdquo;</p>
              <p className="text-slate-600 text-xs mt-1">Try different keywords or check your transcript content</p>
            </div>
          ) : (
            <>
              <p className="text-xs text-slate-500 mb-4">{results.length} result{results.length !== 1 ? 's' : ''} for &ldquo;{query}&rdquo;</p>
              <div className="grid gap-3">
                {results.map((m) => (
                  <div key={m.id}>
                    <MeetingCard meeting={toCardMeeting(m)} />
                    {m.snippets && m.snippets.length > 0 && (
                      <div className="mt-1 ml-12 space-y-1">
                        {m.snippets.map((s, i) => (
                          <div key={i} className="text-xs text-slate-500 italic">
                            <span className="text-slate-400 not-italic">{s.speakerLabel}:</span> &ldquo;{s.text}&rdquo;
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
