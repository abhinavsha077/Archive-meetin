'use client';

export default function LoginPage() {
  const handleGoogleLogin = () => {
    // Will redirect to backend OAuth flow
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
    window.location.href = `${apiUrl}/auth/google/start`;
  };

  return (
    <div className="min-h-screen bg-surface-0 flex">
      {/* Ambient Background */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-15%] right-[-5%] w-[500px] h-[500px] bg-brand-600/[0.08] rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] left-[10%] w-[400px] h-[400px] bg-purple-600/[0.06] rounded-full blur-[100px]" />
      </div>

      {/* Left Panel - Branding */}
      <div className="hidden lg:flex lg:w-1/2 relative items-center justify-center p-12">
        <div className="relative z-10 max-w-lg">
          <div className="flex items-center gap-3 mb-12">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-brand-500 to-purple-500 flex items-center justify-center">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5z" />
                <path d="M2 17l10 5 10-5" />
                <path d="M2 12l10 5 10-5" />
              </svg>
            </div>
            <span className="text-2xl font-heading font-bold text-white">ArcNotesAi</span>
          </div>

          <h1 className="text-4xl font-heading font-bold text-white mb-4 leading-tight">
            Never miss a detail from your meetings again.
          </h1>
          <p className="text-lg text-slate-400 leading-relaxed mb-10">
            AI-powered meeting notes that understand Hindi, English, and
            everything in between.
          </p>

          {/* Feature List */}
          <div className="space-y-4">
            {[
              { icon: 'Mic', text: 'Real-time multilingual transcription' },
              { icon: 'AI', text: 'AI summaries & action item extraction' },
              { icon: 'Calendar', text: 'Google Calendar integration' },
              { icon: 'Search', text: 'Search across all your meetings' },
            ].map((feat) => (
              <div key={feat.text} className="flex items-center gap-3">
                <span className="text-lg">{feat.icon}</span>
                <span className="text-slate-300">{feat.text}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Decorative gradient line */}
        <div className="absolute right-0 top-[15%] bottom-[15%] w-px bg-gradient-to-b from-transparent via-brand-500/30 to-transparent" />
      </div>

      {/* Right Panel - Login Form */}
      <div className="flex-1 flex items-center justify-center p-8 relative z-10">
        <div className="w-full max-w-sm animate-fade-in">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-500 to-purple-500 flex items-center justify-center">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5z" />
                <path d="M2 17l10 5 10-5" />
                <path d="M2 12l10 5 10-5" />
              </svg>
            </div>
            <span className="text-xl font-heading font-bold text-white">ArcNotesAi</span>
          </div>

          <h2 className="text-2xl font-heading font-bold text-white mb-2">Welcome back</h2>
          <p className="text-slate-400 mb-8">Sign in to access your meetings</p>

          <div className="glass-card p-6">
            <button
              onClick={handleGoogleLogin}
              id="google-login-btn"
              className="w-full flex items-center justify-center gap-3 px-5 py-3.5
                       bg-white text-slate-900 font-semibold rounded-xl
                       transition-all duration-300
                       hover:bg-slate-100 hover:shadow-lg hover:shadow-white/10
                       active:scale-[0.98]"
            >
              <svg width="20" height="20" viewBox="0 0 24 24">
                <path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                  fill="#4285F4"
                />
                <path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  fill="#34A853"
                />
                <path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  fill="#EA4335"
                />
              </svg>
              Continue with Google
            </button>

            <div className="mt-4 text-center text-xs text-slate-500">
              By signing in, you agree to our Terms of Service and Privacy Policy
            </div>
          </div>

          <div className="mt-6 text-center text-sm text-slate-500">
            Don&apos;t have an account?{' '}
            <button onClick={handleGoogleLogin} className="text-brand-400 hover:text-brand-300 transition-colors">
              Sign up with Google
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
