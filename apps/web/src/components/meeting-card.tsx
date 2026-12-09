'use client';

import Link from 'next/link';

interface MeetingCardProps {
  meeting: {
    id: string;
    title: string;
    platform: string;
    status: string;
    scheduledStartAt?: string;
    actualStartAt?: string;
    actualEndAt?: string;
    participantCount: number;
    hasSummary: boolean;
  };
}

const platformIcons: Record<string, React.ReactNode> = {
  google_meet: (
    <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center flex-shrink-0">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
        <path
          d="M15.5 10.5V7.5C15.5 6.94772 15.0523 6.5 14.5 6.5H5.5C4.94772 6.5 4.5 6.94772 4.5 7.5V16.5C4.5 17.0523 4.94772 17.5 5.5 17.5H14.5C15.0523 17.5 15.5 17.0523 15.5 16.5V13.5L19.5 16.5V7.5L15.5 10.5Z"
          stroke="#34d399"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  ),
  zoom: (
    <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center flex-shrink-0">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15.5 10.5V7.5C15.5 6.94772 15.0523 6.5 14.5 6.5H5.5C4.94772 6.5 4.5 6.94772 4.5 7.5V16.5C4.5 17.0523 4.94772 17.5 5.5 17.5H14.5C15.0523 17.5 15.5 17.0523 15.5 16.5V13.5L19.5 16.5V7.5L15.5 10.5Z" />
      </svg>
    </div>
  ),
};

const statusConfig: Record<string, { dot: string; label: string; badge: string }> = {
  upcoming: { dot: 'status-upcoming', label: 'Upcoming', badge: 'badge-brand' },
  active: { dot: 'status-active', label: 'Live', badge: 'badge-green' },
  joining: { dot: 'status-active', label: 'Joining...', badge: 'badge-amber' },
  processing: { dot: '', label: 'Processing', badge: 'badge-amber' },
  completed: { dot: 'status-completed', label: 'Completed', badge: 'badge-brand' },
  failed: { dot: '', label: 'Failed', badge: 'badge-red' },
};

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = date.getTime() - now.getTime();
  const diffMins = Math.round(diffMs / 60000);

  if (diffMins > 0) {
    if (diffMins < 60) return `in ${diffMins}m`;
    const hours = Math.floor(diffMins / 60);
    return `in ${hours}h ${diffMins % 60}m`;
  } else {
    const absMins = Math.abs(diffMins);
    if (absMins < 60) return `${absMins}m ago`;
    const hours = Math.floor(absMins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  }
}

function formatMeetingTime(dateStr: string): string {
  return new Date(dateStr).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function MeetingCard({ meeting }: MeetingCardProps) {
  const status = statusConfig[meeting.status] || statusConfig.upcoming;

  return (
    <Link href={`/dashboard/meetings/${meeting.id}`} id={`meeting-${meeting.id}`}>
      <div className="glass-card-hover p-4 flex items-center gap-4 cursor-pointer group">
        {/* Platform Icon */}
        {platformIcons[meeting.platform] || platformIcons.google_meet}

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="text-sm font-semibold text-white truncate group-hover:text-brand-300 transition-colors">
              {meeting.title}
            </h3>
            {meeting.status === 'active' && (
              <span className="badge-green text-[10px]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                LIVE
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            {meeting.scheduledStartAt && (
              <span>{formatMeetingTime(meeting.scheduledStartAt)}</span>
            )}
            <span>-</span>
            <span>{meeting.participantCount} participants</span>
            {meeting.hasSummary && (
              <>
                <span>-</span>
                <span className="text-brand-400">Summary ready</span>
              </>
            )}
          </div>
        </div>

        {/* Time & Status */}
        <div className="text-right flex-shrink-0">
          <div className={`${status.badge} text-[10px] mb-1`}>
            {status.dot && <span className={`w-1.5 h-1.5 rounded-full ${status.dot === 'status-active' ? 'bg-emerald-400' : status.dot === 'status-upcoming' ? 'bg-brand-400' : 'bg-slate-500'}`} />}
            {status.label}
          </div>
          {meeting.scheduledStartAt && (
            <div className="text-xs text-slate-600">
              {formatRelativeTime(meeting.scheduledStartAt)}
            </div>
          )}
        </div>

        {/* Arrow */}
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-slate-600 group-hover:text-brand-400 group-hover:translate-x-1 transition-all flex-shrink-0"
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </div>
    </Link>
  );
}
