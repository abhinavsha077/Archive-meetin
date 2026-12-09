import Link from 'next/link';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-surface-0 flex flex-col">
      {/* Ambient Background */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-20%] left-[-10%] w-[600px] h-[600px] bg-brand-600/[0.07] rounded-full blur-[120px]" />
        <div className="absolute bottom-[-20%] right-[-10%] w-[500px] h-[500px] bg-purple-600/[0.05] rounded-full blur-[120px]" />
        <div className="absolute top-[40%] right-[20%] w-[300px] h-[300px] bg-pink-600/[0.04] rounded-full blur-[100px]" />
      </div>

      {/* Header */}
      <header className="relative z-10 flex items-center justify-between px-8 py-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-500 to-purple-500 flex items-center justify-center">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2L2 7l10 5 10-5-10-5z" />
              <path d="M2 17l10 5 10-5" />
              <path d="M2 12l10 5 10-5" />
            </svg>
          </div>
          <span className="text-xl font-heading font-bold text-white">ArcNotesAi</span>
        </div>
        <Link href="/login" className="btn-primary text-sm">
          Get Started
        </Link>
      </header>

      {/* Hero */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center">
        <div className="animate-fade-in max-w-3xl mx-auto">
          <div className="badge-brand mb-6 mx-auto w-fit">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-pulse-soft" />
            Multilingual Meeting Intelligence
          </div>

          <h1 className="text-5xl md:text-7xl font-heading font-bold leading-tight mb-6">
            <span className="text-white">Your meetings,</span>
            <br />
            <span className="text-gradient">beautifully captured.</span>
          </h1>

          <p className="text-lg md:text-xl text-slate-400 max-w-2xl mx-auto mb-10 leading-relaxed">
            ArcNotesAi joins your meetings, transcribes in real-time - including
            Hindi-English mixed conversations - and delivers summaries, action
            items, and follow-ups automatically.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link href="/login" className="btn-primary text-base px-8 py-3">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                <polyline points="10 17 15 12 10 7" />
                <line x1="15" y1="12" x2="3" y2="12" />
              </svg>
              Start for Free
            </Link>
            <a href="#features" className="btn-secondary text-base px-8 py-3">
              See How It Works
            </a>
          </div>
        </div>

        {/* Feature Pills */}
        <div className="animate-slide-up mt-20 flex flex-wrap items-center justify-center gap-3 max-w-2xl">
          {[
            'Mic Live Transcription',
            '🌐 Hindi + English Mixed',
            '📋 Action Items',
            '🤖 AI Summaries',
            'Calendar Calendar Sync',
            '🔗 Shareable Notes',
          ].map((feat) => (
            <div
              key={feat}
              className="px-4 py-2 rounded-full bg-surface-2/60 border border-white/[0.06] text-sm text-slate-300 backdrop-blur-sm"
            >
              {feat}
            </div>
          ))}
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 text-center py-8 text-sm text-slate-600">
        © 2026 ArcNotesAi. Built with ❤️ for multilingual teams.
      </footer>
    </div>
  );
}
