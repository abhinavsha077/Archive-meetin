'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { meetingsApi } from '@/lib/api';

interface PasteLinkModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function PasteLinkModal({ isOpen, onClose }: PasteLinkModalProps) {
  const router = useRouter();
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [template, setTemplate] = useState('general');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async () => {
    setError('');

    if (!url.trim()) {
      setError('Please paste a meeting link');
      return;
    }

    // Basic URL validation
    try {
      const parsed = new URL(url);
      if (parsed.hostname !== 'meet.google.com') {
        setError('Currently only Google Meet links are supported');
        return;
      }
    } catch {
      setError('Please enter a valid URL');
      return;
    }

    setIsSubmitting(true);

    try {
      const meeting = await meetingsApi.createFromLink({
        meetingUrl: url.trim(),
        title: title.trim() || undefined,
      });
      onClose();
      setUrl('');
      setTitle('');
      router.push(`/dashboard/meetings/${meeting.id}`);
    } catch (err: any) {
      setError(err?.message || 'Failed to add meeting. Please try again.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative w-full max-w-md mx-4 animate-slide-up">
        <div className="glass-card p-6 border border-white/[0.08]">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-lg font-heading font-bold text-white">Add Meeting</h2>
              <p className="text-xs text-slate-500 mt-0.5">Paste a meeting link to start capturing notes</p>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-surface-3 flex items-center justify-center text-slate-400 hover:text-white hover:bg-surface-4 transition-all"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {/* Form */}
          <div className="space-y-4">
            {/* Meeting Link */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Meeting Link
              </label>
              <input
                id="meeting-url-input"
                type="url"
                value={url}
                onChange={(e) => { setUrl(e.target.value); setError(''); }}
                placeholder="https://meet.google.com/abc-defg-hij"
                className="input-field"
                autoFocus
              />
            </div>

            {/* Meeting Title (optional) */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Title <span className="text-slate-600">(optional)</span>
              </label>
              <input
                id="meeting-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Weekly Standup"
                className="input-field"
              />
            </div>

            {/* Note Template */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-2">
                Note Template
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { value: 'general', label: 'Notes General' },
                  { value: 'sales', label: 'Sales Sales' },
                  { value: 'interview', label: 'Interview Interview' },
                  { value: 'standup', label: 'Standup Standup' },
                  { value: 'client_sync', label: 'Client Client' },
                  { value: 'custom', label: 'Custom Custom' },
                ].map((t) => (
                  <button
                    key={t.value}
                    onClick={() => setTemplate(t.value)}
                    className={`px-3 py-2 rounded-lg text-xs font-medium transition-all duration-200 ${
                      template === t.value
                        ? 'bg-brand-500/15 border border-brand-500/30 text-brand-300'
                        : 'bg-surface-3 border border-white/[0.06] text-slate-400 hover:bg-surface-4 hover:text-slate-300'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Error */}
            {error && (
              <div className="flex items-center gap-2 text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                {error}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex gap-3 mt-6">
            <button onClick={onClose} className="btn-secondary flex-1 text-sm">
              Cancel
            </button>
            <button
              id="add-meeting-btn"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="btn-primary flex-1 text-sm"
            >
              {isSubmitting ? (
                <>
                  <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Adding...
                </>
              ) : (
                'Add to Meeting'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
