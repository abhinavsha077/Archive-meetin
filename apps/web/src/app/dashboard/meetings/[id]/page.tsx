'use client';

import { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { meetingsApi, transcriptsApi, type Meeting, type TranscriptSegment, type MeetingSummary, type ActionItem, type Participant, type AskAiResult, type JoinJob } from '@/lib/api';
import { API_URL } from '@/lib/api';

// --- Helpers ------------------------------------------------

function formatTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}

const tagColors: Record<string, string> = {
  action_item: 'badge-amber',
  decision: 'badge-brand',
  question: 'badge-green',
  blocker: 'badge-red',
  risk: 'badge-red',
  pinned: 'badge-amber',
};

type Tab = 'summary' | 'transcript' | 'ask-ai';

// --- Component ----------------------------------------------

export default function MeetingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const meetingId = params.id as string;

  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [summary, setSummary] = useState<MeetingSummary | null>(null);
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>('summary');
  const [showOriginal, setShowOriginal] = useState(false);
  const [aiQuery, setAiQuery] = useState('');
  const [askingAi, setAskingAi] = useState(false);
  const [aiResult, setAiResult] = useState<AskAiResult | null>(null);
  const [generatingSummary, setGeneratingSummary] = useState(false);
  const [emailDraft, setEmailDraft] = useState<{ subject: string; body: string } | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [renamingSpeaker, setRenamingSpeaker] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [joining, setJoining] = useState(false);
  const [agentStatus, setAgentStatus] = useState<string | null>(null);
  const [joinJob, setJoinJob] = useState<JoinJob | null>(null);
  const [agentStuck, setAgentStuck] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [companionCopied, setCompanionCopied] = useState(false);
  const socketRef = useRef<any>(null);

  // --- Initial load ------------------------------------------

  useEffect(() => {
    async function load() {
      try {
        const m = await meetingsApi.get(meetingId);
        setMeeting(m);
        setSegments(m.segments || []);
        setActionItems(m.actionItems || []);
        setParticipants(m.participants || []);
        if (m.summaries && m.summaries.length > 0) {
          setSummary(m.summaries[0] as unknown as MeetingSummary);
        }
        // Restore latest join job state on reload
        const jobs = (m as any).joinJobs as JoinJob[] | undefined;
        if (jobs && jobs.length > 0) {
          const job = jobs[0];
          setJoinJob(job);
          if (!['completed', 'failed'].includes(job.status)) {
            setAgentStatus(job.status);
          }
        }
      } catch (err) {
        console.error('Failed to load meeting:', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [meetingId]);

  // --- WebSocket for live updates ----------------------------

  useEffect(() => {
    let socket: any;

    async function connectSocket() {
      // Dynamically import socket.io-client to avoid SSR issues
      const { io } = await import('socket.io-client');
      socket = io(API_URL, { withCredentials: true });
      socketRef.current = socket;

      socket.on('connect', () => {
        socket.emit('join_meeting', { meetingId });
      });

      socket.on('transcript.segment', (segment: TranscriptSegment) => {
        setSegments((prev) => {
          if (prev.find((s) => s.id === segment.id)) return prev;
          return [...prev, segment].sort((a, b) => a.startMs - b.startMs);
        });
        // Switch to transcript tab automatically during live capture
        setActiveTab((prev) => (prev === 'summary' ? 'transcript' : prev));
      });

      socket.on('meeting.status', (data: { status: string; agentStatus?: string }) => {
        setMeeting((prev) => prev ? { ...prev, status: data.status } : prev);
        if (data.agentStatus) setAgentStatus(data.agentStatus);
      });

      socket.on('summary.updated', (s: MeetingSummary) => {
        setSummary(s);
      });

      socket.on('participants.updated', (list: Participant[]) => {
        setParticipants(list);
      });

      socket.on('speaker.renamed', (data: { oldLabel: string; newLabel: string }) => {
        setSegments((prev) => prev.map((s) =>
          s.speakerLabel === data.oldLabel ? { ...s, speakerLabel: data.newLabel } : s
        ));
      });
    }

    connectSocket();

    return () => {
      if (socket) socket.disconnect();
    };
  }, [meetingId]);

  // --- Actions -----------------------------------------------

  async function handleGenerateSummary(regenerate = false) {
    if (regenerate && !confirm('Regenerate the summary? This will replace the current action items.')) return;
    setGeneratingSummary(true);
    try {
      const s = regenerate
        ? await meetingsApi.regenerateSummary(meetingId)
        : await meetingsApi.generateSummary(meetingId);
      setSummary(s);
      // Refetch meeting so the action items list is in sync
      const refreshed = await meetingsApi.get(meetingId).catch(() => null);
      if (refreshed) {
        setActionItems(refreshed.actionItems || []);
      }
      setActiveTab('summary');
    } catch (err) {
      console.error('Summary generation failed:', err);
    } finally {
      setGeneratingSummary(false);
    }
  }

  function startEditTitle() {
    setTitleDraft(meeting?.title || '');
    setEditingTitle(true);
  }

  async function commitEditTitle() {
    const next = titleDraft.trim();
    if (!next || next === meeting?.title) {
      setEditingTitle(false);
      return;
    }
    setEditingTitle(false);
    setMeeting((prev) => prev ? { ...prev, title: next } : prev);
    try {
      await meetingsApi.update(meetingId, { title: next });
    } catch (err: any) {
      alert(`Update failed: ${err?.message || 'unknown'}`);
      // Reload to revert optimistic update
      const m = await meetingsApi.get(meetingId).catch(() => null);
      if (m) setMeeting(m);
    }
  }

  async function handleDeleteMeeting() {
    if (!confirm('Delete this meeting permanently? Transcripts, summaries, and action items will be lost.')) return;
    setDeleting(true);
    try {
      await meetingsApi.delete(meetingId);
      router.push('/dashboard');
    } catch (err: any) {
      alert(`Delete failed: ${err?.message || 'unknown'}`);
      setDeleting(false);
    }
  }

  async function handleGenerateEmail() {
    try {
      const email = await meetingsApi.generateFollowUpEmail(meetingId);
      setEmailDraft(email);
    } catch (err) {
      console.error('Email generation failed:', err);
    }
  }

  async function handleExport() {
    try {
      const { content } = await meetingsApi.export(meetingId);
      const blob = new Blob([content], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${meeting?.title || 'meeting'}.md`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export failed:', err);
    }
  }

  async function handleCopySummary() {
    if (!summary) return;
    const text = `${meeting?.title}\n\n${summary.abstractText}\n\nKey Takeaways:\n${(summary.keyTakeaways || []).map((t) => `- ${t}`).join('\n')}`;
    navigator.clipboard.writeText(text).catch(() => {});
  }

  async function handleCopyShareLink() {
    if (!meeting?.shareToken) return;
    const url = `${window.location.origin}/share/${meeting.shareToken}`;
    await navigator.clipboard.writeText(url).catch(() => {});
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 2000);
  }

  async function handleCopyCompanionCommand() {
    const cmd = `arcnotes-companion record --meeting-id ${meetingId}`;
    await navigator.clipboard.writeText(cmd).catch(() => {});
    setCompanionCopied(true);
    setTimeout(() => setCompanionCopied(false), 4000);
  }

  async function handleJoinWithBot() {
    setJoining(true);
    setAgentStuck(false);
    setAgentStatus('scheduling');
    try {
      const result = await meetingsApi.triggerJoin(meetingId);
      setAgentStatus(result.status);
      // Immediately fetch the JoinJob so we have a baseline timestamp
      const job = await meetingsApi.getJoinJob(meetingId).catch(() => null);
      setJoinJob(job);
    } catch (err: any) {
      setAgentStatus(null);
      alert(`Failed to start agent: ${err?.message || 'unknown error'}`);
    } finally {
      setJoining(false);
    }
  }

  // Poll JoinJob status while bot is in transit; flag as stuck after 30s no progress
  useEffect(() => {
    if (!agentStatus) return;
    if (['joined', 'capturing', 'completed', 'failed'].includes(agentStatus)) return;

    let cancelled = false;
    const start = Date.now();

    const interval = setInterval(async () => {
      if (cancelled) return;
      try {
        const job = await meetingsApi.getJoinJob(meetingId);
        if (cancelled || !job) return;
        setJoinJob(job);
        if (job.status !== agentStatus) setAgentStatus(job.status);

        // If still in scheduled/launching after 30s, agent is probably not running
        if (Date.now() - start > 30_000 && (job.status === 'scheduled' || job.status === 'launching')) {
          setAgentStuck(true);
        }
      } catch {
        // ignore transient errors
      }
    }, 3_000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [agentStatus, meetingId]);

  async function handleAskAi(question?: string) {
    const q = (question ?? aiQuery).trim();
    if (!q) return;
    setAskingAi(true);
    setAiResult(null);
    try {
      const result = await meetingsApi.ask(meetingId, q);
      setAiResult(result);
    } catch (err) {
      console.error('Ask AI failed:', err);
      setAiResult({ answer: 'Failed to query the meeting. Try again.', sources: [] });
    } finally {
      setAskingAi(false);
    }
  }

  async function handleToggleActionItem(item: ActionItem) {
    const newStatus = item.status === 'done' ? 'open' : 'done';
    // Optimistic update
    setActionItems((prev) => prev.map((i) => i.id === item.id ? { ...i, status: newStatus } : i));
    try {
      await meetingsApi.updateActionItem(meetingId, item.id, { status: newStatus });
    } catch (err) {
      // Roll back on failure
      setActionItems((prev) => prev.map((i) => i.id === item.id ? { ...i, status: item.status } : i));
    }
  }

  function startRenameSpeaker(label: string) {
    setRenamingSpeaker(label);
    setRenameDraft(label);
  }

  async function commitRenameSpeaker() {
    if (!renamingSpeaker || !renameDraft.trim() || renameDraft.trim() === renamingSpeaker) {
      setRenamingSpeaker(null);
      return;
    }
    const oldLabel = renamingSpeaker;
    const newLabel = renameDraft.trim();
    // Optimistic update
    setSegments((prev) => prev.map((s) => s.speakerLabel === oldLabel ? { ...s, speakerLabel: newLabel } : s));
    setRenamingSpeaker(null);
    try {
      await meetingsApi.renameSpeaker(meetingId, oldLabel, newLabel);
    } catch (err) {
      // Roll back
      setSegments((prev) => prev.map((s) => s.speakerLabel === newLabel ? { ...s, speakerLabel: oldLabel } : s));
    }
  }

  // --- Loading state -----------------------------------------

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32 text-slate-500 text-sm animate-fade-in">
        Loading meeting...
      </div>
    );
  }

  if (!meeting) {
    return (
      <div className="flex items-center justify-center py-32 text-slate-500 text-sm animate-fade-in">
        Meeting not found.
      </div>
    );
  }

  const durationMs = meeting.actualEndAt && meeting.actualStartAt
    ? new Date(meeting.actualEndAt).getTime() - new Date(meeting.actualStartAt).getTime()
    : null;
  const durationLabel = durationMs
    ? `${Math.floor(durationMs / 60000)}m`
    : null;

  const isLive = meeting.status === 'active';

  return (
    <div className="animate-fade-in">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                <path d="M15.5 10.5V7.5C15.5 6.94772 15.0523 6.5 14.5 6.5H5.5C4.94772 6.5 4.5 6.94772 4.5 7.5V16.5C4.5 17.0523 4.94772 17.5 5.5 17.5H14.5C15.0523 17.5 15.5 17.0523 15.5 16.5V13.5L19.5 16.5V7.5L15.5 10.5Z" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            {isLive ? (
              <span className="badge-green text-[10px] flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                LIVE
              </span>
            ) : (
              <span className="badge-brand text-[10px]">{meeting.status.charAt(0).toUpperCase() + meeting.status.slice(1)}</span>
            )}
            {durationLabel && <span className="text-xs text-slate-500">- {durationLabel}</span>}
          </div>
          {editingTitle ? (
            <input
              type="text"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitEditTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitEditTitle();
                if (e.key === 'Escape') setEditingTitle(false);
              }}
              autoFocus
              className="text-2xl font-heading font-bold text-white bg-surface-3 border border-brand-500/40 rounded-lg px-3 py-1 outline-none w-full max-w-xl"
            />
          ) : (
            <h1
              className="text-2xl font-heading font-bold text-white cursor-text hover:bg-surface-2 rounded-lg px-2 -ml-2 py-1 inline-block transition-colors"
              onClick={startEditTitle}
              title="Click to rename"
            >
              {meeting.title}
            </h1>
          )}
          <p className="text-sm text-slate-500 mt-1">
            {meeting.scheduledStartAt
              ? new Date(meeting.scheduledStartAt).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
              : 'Ad hoc meeting'}
            {' '}- {meeting._count?.participants ?? meeting.participants?.length ?? 0} participants
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* Record with Native Companion */}
          <button
            className="text-sm px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25 transition-all flex items-center gap-2"
            onClick={handleCopyCompanionCommand}
            title="Record meeting audio directly via native companion (No bot join required)"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/>
              <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
              <line x1="12" y1="19" x2="12" y2="22"/>
            </svg>
            {companionCopied ? 'Command Copied!' : 'Native Companion'}
          </button>
          {/* Join with Bot - only when meeting hasn't started and we have a URL */}
          {meeting.meetingUrl && !['active', 'completed', 'processing'].includes(meeting.status) && (
            <button
              className="btn-primary text-sm"
              onClick={handleJoinWithBot}
              disabled={joining || !!agentStatus && agentStatus !== 'failed'}
              title="Send a Playwright bot to join this meeting"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" /><polygon points="10 8 16 12 10 16 10 8" />
              </svg>
              {joining ? 'Starting...' : agentStatus ? `Bot: ${agentStatus.replace(/_/g, ' ')}` : 'Join with Bot'}
            </button>
          )}
          {meeting.shareToken && (
            <button className="btn-ghost text-sm" onClick={handleCopyShareLink}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
              </svg>
              {shareCopied ? 'Copied!' : 'Share'}
            </button>
          )}
          <button className="btn-ghost text-sm" onClick={handleCopySummary}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
            Copy
          </button>
          <button className="btn-secondary text-sm" onClick={handleExport}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Export
          </button>
          <button
            className="text-sm px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 transition-all flex items-center gap-2"
            onClick={handleDeleteMeeting}
            disabled={deleting}
            title="Delete this meeting and all its data"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6l-2 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L5 6" />
              <path d="M10 11v6M14 11v6" />
              <path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
            </svg>
            {deleting ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </div>

      {/* Native companion command banner */}
      {companionCopied && (
        <div className="mb-6 p-3.5 rounded-xl bg-emerald-500/[0.1] border border-emerald-500/30 text-xs text-emerald-200 flex items-center justify-between animate-fade-in shadow-lg">
          <div className="flex items-center gap-2">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-emerald-400 flex-shrink-0">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" />
            </svg>
            <span>
              <strong className="text-emerald-300">Command copied:</strong>{' '}
              <code className="font-mono bg-black/40 px-2 py-0.5 rounded text-emerald-300 select-all">arcnotes-companion record --meeting-id {meetingId}</code>
              <span className="text-slate-400 ml-2">Run in PowerShell/Terminal to capture local mic &amp; meeting loopback audio directly without bots!</span>
            </span>
          </div>
        </div>
      )}

      {/* Agent lifecycle banner */}
      {agentStatus && (
        <div className={`glass-card p-3 mb-6 ${
          agentStatus === 'failed' ? 'border-red-500/30'
          : agentStuck ? 'border-amber-500/30'
          : 'border-brand-500/20'
        }`}>
          <div className="flex items-center gap-3">
            <div className={`w-2 h-2 rounded-full ${
              agentStatus === 'failed' ? 'bg-red-400'
              : agentStuck ? 'bg-amber-400'
              : 'bg-brand-400 animate-pulse'
            }`} />
            <span className="text-sm text-slate-300">
              Bot status: <span className={
                agentStatus === 'failed' ? 'text-red-300 font-medium'
                : agentStuck ? 'text-amber-300 font-medium'
                : 'text-brand-300 font-medium'
              }>{agentStatus.replace(/_/g, ' ')}</span>
            </span>
            <span className="text-xs text-slate-500 ml-auto">
              {joinJob ? `Job ${joinJob.id.slice(0, 8)}` : 'Live updates via WebSocket'}
            </span>
          </div>
          {agentStuck && (
            <div className="mt-2 text-xs text-amber-200/90 bg-amber-500/[0.06] border border-amber-500/15 rounded-lg p-2.5">
              <span className="font-medium text-amber-300">Looks stuck.</span> The agent service might not be running.
              Open a terminal and run: <code className="font-mono text-amber-200">npm run dev --workspace @arcnotesai/agent</code>
              {' '}See docs/LOCAL_DEPLOYMENT.md for the full local setup.
            </div>
          )}
          {agentStatus === 'failed' && joinJob?.errorMessage && (
            <div className="mt-2 text-xs text-red-300 bg-red-500/[0.06] border border-red-500/15 rounded-lg p-2.5">
              <span className="font-medium">Error:</span> {joinJob.errorMessage}
            </div>
          )}
        </div>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-[1fr_320px] gap-6">

        {/* Left: Tabs */}
        <div>
          <div className="flex items-center gap-1 border-b border-white/[0.06] mb-6">
            {([
              { key: 'summary' as Tab, label: 'Summary' },
              { key: 'transcript' as Tab, label: `Transcript${segments.length ? ` (${segments.length})` : ''}` },
              { key: 'ask-ai' as Tab, label: 'Ask AI' },
            ]).map((tab) => (
              <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                className={activeTab === tab.key ? 'tab-button-active' : 'tab-button'}>
                {tab.label}
              </button>
            ))}
          </div>

          {/* Summary Tab */}
          {activeTab === 'summary' && (
            <div className="space-y-6 animate-fade-in">
              {!summary ? (
                <div className="glass-card p-8 text-center">
                  <p className="text-slate-500 text-sm mb-4">
                    {meeting.summaryStatus === 'generating'
                      ? 'Generating summary...'
                      : segments.length === 0
                        ? 'No transcript yet. Start a capture to generate notes.'
                        : 'Summary not yet generated.'}
                  </p>
                  {segments.length > 0 && meeting.summaryStatus !== 'generating' && (
                    <button className="btn-primary text-sm" onClick={() => handleGenerateSummary(false)} disabled={generatingSummary}>
                      {generatingSummary ? 'Generating...' : 'Generate Summary'}
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {/* Regenerate strip - visible when a summary exists */}
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500">Generated {summary.generatedAt ? new Date(summary.generatedAt).toLocaleString() : 'recently'}</span>
                    <button
                      onClick={() => handleGenerateSummary(true)}
                      disabled={generatingSummary}
                      className="text-xs px-3 py-1.5 rounded-lg bg-surface-3 border border-white/[0.06] text-slate-400 hover:text-slate-200 hover:bg-surface-4 transition-all flex items-center gap-1.5"
                      title="Wipe current summary + action items and regenerate from the transcript"
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" />
                        <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                      </svg>
                      {generatingSummary ? 'Regenerating...' : 'Regenerate'}
                    </button>
                  </div>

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
                    <div className="glass-card p-5 border-red-500/10">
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

          {/* Transcript Tab */}
          {activeTab === 'transcript' && (
            <div className="animate-fade-in">
              {(() => {
                const hasMock = segments.some((s) => (s.tags as string[]).includes('mock'));
                const captionCount = segments.filter((s) => (s.tags as string[]).includes('caption')).length;
                const realAsrCount = segments.filter((s) => !(s.tags as string[]).includes('mock') && !(s.tags as string[]).includes('caption') && !(s.tags as string[]).includes('pinned')).length;

                if (hasMock) {
                  return (
                    <div className="mb-4 p-3 rounded-lg bg-amber-500/[0.08] border border-amber-500/20 text-xs text-amber-200/90 flex items-start gap-2">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="flex-shrink-0 mt-0.5">
                        <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
                      </svg>
                      <div>
                        <span className="font-medium text-amber-300">Stale mock segments from a previous capture.</span> The mock fallback has been removed. Delete this meeting and start a fresh capture to use real transcription.
                      </div>
                    </div>
                  );
                }
                if (captionCount > 0 && realAsrCount === 0) {
                  return (
                    <div className="mb-4 p-3 rounded-lg bg-emerald-500/[0.08] border border-emerald-500/20 text-xs text-emerald-200/90 flex items-start gap-2">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="flex-shrink-0 mt-0.5">
                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" />
                      </svg>
                      <div>
                        <span className="font-medium text-emerald-300">Real captions from Google Meet.</span> Free path - Meet's built-in live captions are scraped by the extension. Set <code className="font-mono">OPENAI_API_KEY</code> in your <code className="font-mono">.env</code> for higher-quality Whisper transcription.
                      </div>
                    </div>
                  );
                }
                if (realAsrCount > 0) {
                  return (
                    <div className="mb-4 p-3 rounded-lg bg-brand-500/[0.08] border border-brand-500/20 text-xs text-brand-200/90 flex items-start gap-2">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="flex-shrink-0 mt-0.5">
                        <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" />
                      </svg>
                      <div>
                        <span className="font-medium text-brand-300">Real Whisper transcription.</span> Audio chunks are being transcribed by OpenAI Whisper.
                      </div>
                    </div>
                  );
                }
                return null;
              })()}
              <div className="flex items-center gap-3 mb-4">
                <button onClick={() => setShowOriginal(false)}
                  className={`text-xs font-medium px-3 py-1.5 rounded-lg transition-all ${!showOriginal ? 'bg-brand-500/15 text-brand-300' : 'text-slate-500 hover:text-slate-300'}`}>
                  English
                </button>
                <button onClick={() => setShowOriginal(true)}
                  className={`text-xs font-medium px-3 py-1.5 rounded-lg transition-all ${showOriginal ? 'bg-brand-500/15 text-brand-300' : 'text-slate-500 hover:text-slate-300'}`}>
                  Original
                </button>
                {isLive && (
                  <span className="badge-green text-[10px] ml-auto flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Live
                  </span>
                )}
              </div>
              {segments.length === 0 ? (
                <div className="glass-card p-8 text-center text-slate-500 text-sm">
                  {isLive ? 'Waiting for speech...' : 'No transcript available.'}
                </div>
              ) : (
                <div className="space-y-1">
                  {segments.map((seg) => {
                    const isPinned = (seg.tags as string[]).includes('pinned');
                    return (
                    <div
                      key={seg.id}
                      className={`p-4 group rounded-xl transition-colors ${
                        isPinned
                          ? 'bg-amber-500/[0.06] border border-amber-500/25 hover:bg-amber-500/[0.1]'
                          : 'glass-card-hover'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span className="text-[10px] font-mono text-slate-600 pt-0.5 w-10 flex-shrink-0">{formatTime(seg.startMs)}</span>
                        {isPinned && (
                          <span className="text-amber-400 flex-shrink-0 pt-0.5" title="Pinned by user during meeting">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M16 3l-1.5 1.5 2.5 2.5L11 13l-1.5-1.5L8 13l4 4-5 5h1.5l5-5 4 4 1.5-1.5-1.5-1.5 6-6 2.5 2.5L22 12 13 3z"/>
                            </svg>
                          </span>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            {renamingSpeaker === seg.speakerLabel ? (
                              <input
                                value={renameDraft}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                onBlur={commitRenameSpeaker}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitRenameSpeaker();
                                  if (e.key === 'Escape') setRenamingSpeaker(null);
                                }}
                                autoFocus
                                className="text-xs font-semibold bg-surface-3 border border-brand-500/40 rounded px-1.5 py-0.5 text-white outline-none w-32"
                              />
                            ) : (
                              <button
                                onClick={() => startRenameSpeaker(seg.speakerLabel)}
                                className="text-xs font-semibold text-slate-300 hover:text-brand-300 transition-colors cursor-pointer"
                                title="Click to rename across all segments"
                              >
                                {seg.speakerLabel}
                              </button>
                            )}
                            {seg.source === 'MIC' && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20" title="Captured from local microphone">
                                You (Local)
                              </span>
                            )}
                            {seg.source === 'SYSTEM' && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" title="Captured from meeting system audio">
                                Meeting (Remote)
                              </span>
                            )}
                            {seg.originalLanguage !== 'en' && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 border border-purple-500/20">
                                {seg.originalLanguage}
                              </span>
                            )}
                            {(seg.tags as string[]).map((tag) => (
                              <span key={tag} className={`${tagColors[tag] || 'badge-brand'} text-[9px]`}>
                                {tag.replace('_', ' ')}
                              </span>
                            ))}
                          </div>
                          <p className={`text-sm leading-relaxed ${isPinned ? 'text-amber-100/90 font-medium' : 'text-slate-400'}`}>
                            {showOriginal ? seg.originalText : seg.englishText}
                          </p>
                          {showOriginal && seg.originalLanguage !== 'en' && (
                            <p className="text-xs text-slate-600 mt-1 italic">{'>'} {seg.englishText}</p>
                          )}
                        </div>
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Ask AI Tab */}
          {activeTab === 'ask-ai' && (
            <div className="animate-fade-in">
              <div className="glass-card p-6 mb-4">
                <h3 className="text-sm font-semibold text-slate-300 mb-3">Ask about this meeting</h3>
                <form className="flex gap-3" onSubmit={(e) => { e.preventDefault(); handleAskAi(); }}>
                  <input
                    type="text"
                    value={aiQuery}
                    onChange={(e) => setAiQuery(e.target.value)}
                    placeholder="e.g., What are the main blockers? Who owns the API work?"
                    className="input-field flex-1"
                    disabled={askingAi}
                  />
                  <button type="submit" className="btn-primary text-sm px-6" disabled={askingAi || !aiQuery.trim()}>
                    {askingAi ? 'Thinking...' : 'Ask'}
                  </button>
                </form>
              </div>
              <div className="mb-4">
                <p className="text-xs text-slate-500 mb-2">Suggested questions:</p>
                <div className="flex flex-wrap gap-2">
                  {['What were the main decisions?', 'Who has action items?', 'What are the blockers?', 'Summarize key points'].map((q) => (
                    <button key={q} onClick={() => { setAiQuery(q); handleAskAi(q); }}
                      className="text-xs px-3 py-1.5 rounded-full bg-surface-3 border border-white/[0.06] text-slate-400 hover:text-slate-200 hover:bg-surface-4 transition-all">
                      {q}
                    </button>
                  ))}
                </div>
              </div>
              {!aiResult && !askingAi && (
                <div className="glass-card p-6 text-center text-slate-500">
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="mx-auto mb-3 text-slate-600">
                    <circle cx="12" cy="12" r="10" /><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" /><line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>
                  <p className="text-sm">Ask a question and AI will analyze the transcript to answer.</p>
                </div>
              )}
              {askingAi && (
                <div className="glass-card p-6 text-center text-slate-500 text-sm">Searching transcript...</div>
              )}
              {aiResult && !askingAi && (
                <div className="space-y-4 animate-fade-in">
                  <div className="glass-card p-5">
                    <h3 className="text-xs font-semibold text-brand-400 uppercase tracking-wider mb-3">Answer</h3>
                    <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{aiResult.answer}</p>
                  </div>
                  {aiResult.sources.length > 0 && (
                    <div className="glass-card p-5">
                      <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Sources</h3>
                      <div className="space-y-2">
                        {aiResult.sources.map((src) => (
                          <div key={src.id} className="text-sm">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-[10px] font-mono text-slate-600">{formatTime(src.startMs)}</span>
                              <span className="text-xs font-semibold text-slate-300">{src.speakerLabel}</span>
                            </div>
                            <p className="text-xs text-slate-400 leading-relaxed">{src.englishText}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Rail */}
        <div className="space-y-4">
          {/* Participants */}
          {participants.length > 0 && (
            <div className="glass-card p-4">
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
                Participants ({participants.length})
              </h3>
              <div className="space-y-2">
                {participants.map((p) => (
                  <div key={p.id} className="flex items-center gap-2">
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

          {/* Action Items */}
          <div className="glass-card p-4">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
              Action Items ({actionItems.length})
            </h3>
            {actionItems.length === 0 ? (
              <p className="text-xs text-slate-500">
                {summary ? 'No action items found.' : 'Generate a summary to extract action items.'}
              </p>
            ) : (
              <div className="space-y-3">
                {actionItems.map((item) => {
                  const isDone = item.status === 'done';
                  return (
                    <div key={item.id} className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={isDone}
                        onChange={() => handleToggleActionItem(item)}
                        className="mt-1 w-3.5 h-3.5 rounded border-slate-600 bg-surface-3 text-brand-500 focus:ring-brand-500/30 cursor-pointer"
                      />
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm leading-snug ${isDone ? 'text-slate-500 line-through' : 'text-slate-300'}`}>
                          {item.title}
                        </p>
                        {item.ownerName && (
                          <p className="text-[11px] text-slate-500 mt-1">{item.ownerName}</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Generate Summary CTA (if missing) */}
          {!summary && segments.length > 0 && (
            <button className="glass-card-hover p-4 w-full text-left group" onClick={() => handleGenerateSummary(false)} disabled={generatingSummary}>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-brand-500/10 border border-brand-500/20 flex items-center justify-center">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#818cf8" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2L2 7l10 5 10-5-10-5z" /><path d="M2 17l10 5 10-5" /><path d="M2 12l10 5 10-5" />
                  </svg>
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-300 group-hover:text-white transition-colors">
                    {generatingSummary ? 'Generating...' : 'Generate Summary + Action Items'}
                  </p>
                  <p className="text-[11px] text-slate-500">AI analyzes {segments.length} transcript segments</p>
                </div>
              </div>
            </button>
          )}

          {/* Follow-up Email */}
          <button className="glass-card-hover p-4 w-full text-left group" onClick={handleGenerateEmail}>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-brand-500/10 border border-brand-500/20 flex items-center justify-center">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#818cf8" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-medium text-slate-300 group-hover:text-white transition-colors">Generate Follow-up Email</p>
                <p className="text-[11px] text-slate-500">Draft an email with summary & action items</p>
              </div>
            </div>
          </button>

          {/* Email Draft */}
          {emailDraft && (
            <div className="glass-card p-4">
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Email Draft</h3>
              <p className="text-xs font-medium text-slate-300 mb-1">{emailDraft.subject}</p>
              <pre className="text-xs text-slate-500 whitespace-pre-wrap font-sans leading-relaxed max-h-48 overflow-y-auto">{emailDraft.body}</pre>
              <button className="mt-2 text-xs text-brand-400 hover:text-brand-300" onClick={() => navigator.clipboard.writeText(`Subject: ${emailDraft.subject}\n\n${emailDraft.body}`)}>
                Copy email
              </button>
            </div>
          )}

          {/* Next Steps */}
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
    </div>
  );
}
