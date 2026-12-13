import './globals.css';
import type { Metadata } from 'next';
import { AuthProvider } from '@/lib/auth';
import { Providers } from '@/components/ui';
import { THEME_BOOT } from '@/lib/theme';

export const metadata: Metadata = {
  title: 'Smart Assessment & Live Proctoring Portal — AITR × Geeks of Gurukul',
  description: 'Smart Assessments. Secure Examinations. Better Academic Insights.',
  icons: { icon: '/brand/aitr-logo.png' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body>
        <AuthProvider>
          <Providers>{children}</Providers>
        </AuthProvider>
      </body>
    </html>
  );
}
