'use client';

import { useState, useEffect } from 'react';
import { authApi, type UserSettings } from '@/lib/api';

const DEFAULT_SETTINGS: UserSettings = {
  botDisplayName: 'ArcNotesAi Bot',
  defaultLanguage: 'auto',
  retentionDays: 365,
  defaultTemplate: 'general',
  glossary: [],
};

export default function SettingsPage() {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [glossaryDraft, setGlossaryDraft] = useState({ term: '', definition: '' });

  useEffect(() => {
    authApi.getSettings()
      .then(({ settings }) => setSettings({ ...DEFAULT_SETTINGS, ...settings }))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  function update<K extends keyof UserSettings>(key: K, value: UserSettings[K]) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave() {
    setSaving(true);
    try {
      const { settings: saved } = await authApi.updateSettings(settings);
      setSettings({ ...DEFAULT_SETTINGS, ...saved });
      setSavedAt(Date.now());
      setTimeout(() => setSavedAt(null), 2500);
    } catch (err) {
      console.error('Save settings failed:', err);
    } finally {
      setSaving(false);
    }
  }

  function addGlossaryItem() {
    if (!glossaryDraft.term.trim()) return;
    update('glossary', [...(settings.glossary || []), { ...glossaryDraft }]);
    setGlossaryDraft({ term: '', definition: '' });
  }

  function removeGlossaryItem(idx: number) {
    update('glossary', (settings.glossary || []).filter((_, i) => i !== idx));
  }

  if (loading) {
    return <div className="text-center py-32 text-slate-500 text-sm animate-fade-in">Loading settings...</div>;
  }

  return (
    <div className="animate-fade-in max-w-2xl">
      <div className="mb-8">
        <h1 className="text-2xl font-heading font-bold text-white">Settings</h1>
        <p className="text-sm text-slate-500 mt-1">Configure your ArcNotesAi preferences</p>
      </div>

      <div className="space-y-6">
        {/* General */}
        <div className="glass-card p-6">
          <h2 className="text-sm font-semibold text-white mb-4">General</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Bot Display Name</label>
              <input
                type="text"
                value={settings.botDisplayName ?? ''}
                onChange={(e) => update('botDisplayName', e.target.value)}
                className="input-field"
                placeholder="ArcNotesAi Bot"
              />
              <p className="text-[11px] text-slate-600 mt-1">
                Shown when the agent joins a meeting on your behalf
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Default Note Template</label>
              <select
                value={settings.defaultTemplate ?? 'general'}
                onChange={(e) => update('defaultTemplate', e.target.value)}
                className="input-field"
              >
                <option value="general">General</option>
                <option value="sales">Sales</option>
                <option value="interview">Interview</option>
                <option value="standup">Standup</option>
                <option value="client_sync">Client Sync</option>
                <option value="custom">Custom</option>
              </select>
            </div>
          </div>
        </div>

        {/* Language */}
        <div className="glass-card p-6">
          <h2 className="text-sm font-semibold text-white mb-4">Language & Transcription</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Default Language</label>
              <select
                value={settings.defaultLanguage ?? 'auto'}
                onChange={(e) => update('defaultLanguage', e.target.value)}
                className="input-field"
              >
                <option value="auto">Auto-detect</option>
                <option value="en">English</option>
                <option value="hi">Hindi</option>
                <option value="hi-en">Hindi + English (Code-mixed)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Glossary */}
        <div className="glass-card p-6">
          <h2 className="text-sm font-semibold text-white mb-2">Glossary</h2>
          <p className="text-xs text-slate-500 mb-4">
            Custom vocabulary used to bias the transcription model toward your jargon
          </p>

          {(settings.glossary || []).length > 0 && (
            <div className="space-y-2 mb-4">
              {(settings.glossary || []).map((g, i) => (
                <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-surface-1 border border-white/[0.04]">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-200 font-medium">{g.term}</p>
                    {g.definition && <p className="text-xs text-slate-500 mt-0.5">{g.definition}</p>}
                  </div>
                  <button
                    onClick={() => removeGlossaryItem(i)}
                    className="text-xs text-slate-500 hover:text-red-400 transition-colors"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-[1fr_2fr_auto] gap-2">
            <input
              value={glossaryDraft.term}
              onChange={(e) => setGlossaryDraft((d) => ({ ...d, term: e.target.value }))}
              placeholder="Term"
              className="input-field"
            />
            <input
              value={glossaryDraft.definition}
              onChange={(e) => setGlossaryDraft((d) => ({ ...d, definition: e.target.value }))}
              placeholder="Definition (optional)"
              className="input-field"
            />
            <button onClick={addGlossaryItem} className="btn-secondary text-xs px-4">Add</button>
          </div>
        </div>

        {/* Privacy */}
        <div className="glass-card p-6">
          <h2 className="text-sm font-semibold text-white mb-4">Privacy & Data</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Transcript Retention (days)</label>
              <select
                value={settings.retentionDays ?? 365}
                onChange={(e) => update('retentionDays', parseInt(e.target.value, 10))}
                className="input-field"
              >
                <option value="30">30 days</option>
                <option value="90">90 days</option>
                <option value="180">6 months</option>
                <option value="365">1 year</option>
                <option value="0">Forever</option>
              </select>
            </div>
          </div>
        </div>

        {/* Save */}
        <div className="flex items-center justify-end gap-3">
          {savedAt && <span className="text-xs text-emerald-400">Saved!</span>}
          <button className="btn-primary text-sm px-6" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  );
}
