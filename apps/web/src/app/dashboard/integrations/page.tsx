'use client';

import { useState, useEffect } from 'react';
import { calendarApi, authApi, API_URL } from '@/lib/api';

const EXTENSION_PATH = 'T:\\ArcX\\Archive-meetin\\apps\\extension\\dist';

export default function IntegrationsPage() {
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [user, setUser] = useState<{ name: string; email: string } | null>(null);
  const [showExtensionGuide, setShowExtensionGuide] = useState(false);

  useEffect(() => {
    authApi.me().then(({ user: u }) => {
      if (u) setUser(u);
    }).catch(() => {});
    // Check if calendar is connected by trying to list events
    calendarApi.events().then((evs) => {
      setCalendarConnected(true);
    }).catch(() => {
      setCalendarConnected(false);
    });
  }, []);

  const [syncError, setSyncError] = useState<string | null>(null);

  async function handleCalendarSync() {
    setSyncing(true);
    setSyncError(null);
    try {
      await calendarApi.sync();
      setCalendarConnected(true);
    } catch (err: any) {
      setSyncError(err?.message || 'Sync failed');
    } finally {
      setSyncing(false);
    }
  }

  async function handleDisconnectGoogle() {
    if (!confirm('Disconnect your Google account? You\'ll need to sign in again to access calendar and login.')) return;
    try {
      await authApi.disconnectGoogle();
      // Then redirect to OAuth start so they can re-auth fresh
      window.location.href = `${API_URL}/auth/google/start`;
    } catch (err: any) {
      alert(`Disconnect failed: ${err?.message || 'unknown'}`);
    }
  }

  return (
    <div className="animate-fade-in">
      <div className="mb-8">
        <h1 className="text-2xl font-heading font-bold text-white">Integrations</h1>
        <p className="text-sm text-slate-500 mt-1">Connect your accounts and tools</p>
      </div>

      <div className="grid gap-4 max-w-2xl">
        {/* Google Account */}
        <div className="glass-card p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-white/[0.06] flex items-center justify-center">
                <svg width="24" height="24" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                </svg>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Google Account</h3>
                <p className="text-xs text-slate-500">Required for sign-in and calendar access</p>
              </div>
            </div>
            {user ? (
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <span className="badge-green text-[10px] mb-1 block">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    Connected
                  </span>
                  <span className="text-[11px] text-slate-500">{user.email}</span>
                </div>
                <button
                  onClick={handleDisconnectGoogle}
                  className="text-xs px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 transition-all"
                  title="Useful when calendar sync returns 401 (token expired)"
                >
                  Disconnect & Re-auth
                </button>
              </div>
            ) : (
              <a href={`${API_URL}/auth/google/start`} className="btn-primary text-xs px-4 py-2">
                Connect
              </a>
            )}
          </div>
        </div>

        {/* Google Calendar */}
        <div className="glass-card p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-white/[0.06] flex items-center justify-center">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#818cf8" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Google Calendar</h3>
                <p className="text-xs text-slate-500">Auto-detect meetings and sync schedules</p>
              </div>
            </div>
            {calendarConnected ? (
              <div className="flex items-center gap-2">
                <span className="badge-green text-[10px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Connected
                </span>
                <button className="btn-secondary text-xs px-3 py-1.5" onClick={handleCalendarSync} disabled={syncing}>
                  {syncing ? 'Syncing...' : 'Sync'}
                </button>
              </div>
            ) : (
              <button className="btn-primary text-xs px-4 py-2" onClick={() => { window.location.href = `${API_URL}/auth/google/start`; }}>
                Connect
              </button>
            )}
          </div>
          {syncError && (
            <div className="mt-3 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-300 flex items-start gap-2">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="flex-shrink-0 mt-0.5">
                <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <div>
                <p className="font-medium text-red-300 mb-0.5">Sync failed</p>
                <p className="text-red-400/80">{syncError}</p>
                {syncError.includes('401') || syncError.includes('reconnect') ? (
                  <p className="mt-1.5 text-slate-400">
                    Click <span className="text-red-300 font-medium">Disconnect &amp; Re-auth</span> on the Google Account card above.
                  </p>
                ) : null}
              </div>
            </div>
          )}
        </div>

        {/* Chrome Extension */}
        <div className="glass-card p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-white/[0.06] flex items-center justify-center">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                  <line x1="8" y1="21" x2="16" y2="21" />
                  <line x1="12" y1="17" x2="12" y2="21" />
                </svg>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Chrome Extension</h3>
                <p className="text-xs text-slate-500">Capture meeting audio directly from your browser</p>
              </div>
            </div>
            <button
              className="btn-secondary text-xs px-4 py-2"
              id="install-extension-btn"
              onClick={() => setShowExtensionGuide(true)}
            >
              How to install
            </button>
          </div>
        </div>

        {showExtensionGuide && (
          <ExtensionInstallGuide onClose={() => setShowExtensionGuide(false)} />
        )}

        {/* Future: Zoom */}
        <div className="glass-card p-5 opacity-50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-white/[0.06] flex items-center justify-center">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M15.5 10.5V7.5C15.5 6.94772 15.0523 6.5 14.5 6.5H5.5C4.94772 6.5 4.5 6.94772 4.5 7.5V16.5C4.5 17.0523 4.94772 17.5 5.5 17.5H14.5C15.0523 17.5 15.5 17.0523 15.5 16.5V13.5L19.5 16.5V7.5L15.5 10.5Z" />
                </svg>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Zoom</h3>
                <p className="text-xs text-slate-500">Coming soon - Zoom web meeting support</p>
              </div>
            </div>
            <span className="text-[10px] text-slate-600 font-medium">Coming Soon</span>
          </div>
        </div>

        {/* Future: Outlook */}
        <div className="glass-card p-5 opacity-50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-white/[0.06] flex items-center justify-center">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                  <polyline points="22,6 12,13 2,6" />
                </svg>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Outlook Calendar</h3>
                <p className="text-xs text-slate-500">Coming soon - Microsoft 365 calendar sync</p>
              </div>
            </div>
            <span className="text-[10px] text-slate-600 font-medium">Coming Soon</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ExtensionInstallGuide({ onClose }: { onClose: () => void }) {
  const [copied, setCopied] = useState(false);

  const copy = (text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={onClose} />
      <div className="relative w-full max-w-lg mx-4 animate-slide-up">
        <div className="glass-card p-6 border border-white/[0.08]">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-lg font-heading font-bold text-white">Install the Chrome Extension</h2>
              <p className="text-xs text-slate-500 mt-0.5">Dev mode - load unpacked. Chrome Web Store version coming soon.</p>
            </div>
            <button onClick={onClose} className="w-8 h-8 rounded-lg bg-surface-3 flex items-center justify-center text-slate-400 hover:text-white hover:bg-surface-4 transition-all">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <ol className="space-y-3 text-sm text-slate-300">
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-brand-500/15 text-brand-300 flex items-center justify-center text-xs font-bold flex-shrink-0">1</span>
              <div>
                Open <code className="px-1.5 py-0.5 rounded bg-surface-3 text-brand-300 font-mono text-xs">chrome://extensions</code> in your browser
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-brand-500/15 text-brand-300 flex items-center justify-center text-xs font-bold flex-shrink-0">2</span>
              <div>Toggle <span className="text-white font-medium">Developer mode</span> (top-right)</div>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-brand-500/15 text-brand-300 flex items-center justify-center text-xs font-bold flex-shrink-0">3</span>
              <div>
                Click <span className="text-white font-medium">Load unpacked</span> and select this folder:
                <div className="mt-2 flex items-center gap-2 p-2 rounded-lg bg-surface-3 border border-white/[0.06]">
                  <code className="text-xs font-mono text-slate-300 flex-1 truncate">{EXTENSION_PATH}</code>
                  <button onClick={() => copy(EXTENSION_PATH)} className="text-xs text-brand-400 hover:text-brand-300">
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-brand-500/15 text-brand-300 flex items-center justify-center text-xs font-bold flex-shrink-0">4</span>
              <div>Open the extension popup, paste your <code className="px-1.5 py-0.5 rounded bg-surface-3 text-brand-300 font-mono text-xs">LOCAL_EXTENSION_TOKEN</code> in Settings, save</div>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-brand-500/15 text-brand-300 flex items-center justify-center text-xs font-bold flex-shrink-0">5</span>
              <div>Open a Google Meet, click the extension, then <span className="text-white font-medium">Start Notes</span></div>
            </li>
          </ol>

          <div className="mt-5 p-3 rounded-lg bg-amber-500/[0.06] border border-amber-500/15 text-xs text-slate-400">
            <span className="text-amber-300 font-medium">Heads up:</span> the local token is a dev-only shortcut.
            It must match the <code className="font-mono">LOCAL_EXTENSION_TOKEN</code> set in your API <code className="font-mono">.env</code> file.
          </div>

          <div className="mt-5 flex justify-end">
            <button onClick={onClose} className="btn-secondary text-sm">Got it</button>
          </div>
        </div>
      </div>
    </div>
  );
}
