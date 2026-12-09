import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ArcNotesAi - Multilingual AI Meeting Assistant',
  description:
    'Capture, transcribe, translate, and summarize your meetings with AI. Supports Hindi-English code-mixed conversations with smart action item extraction.',
  keywords: ['meeting notes', 'AI assistant', 'transcription', 'multilingual', 'Hindi English'],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-surface-0">
        {children}
      </body>
    </html>
  );
}
