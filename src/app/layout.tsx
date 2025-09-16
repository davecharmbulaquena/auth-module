import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import { SessionProvider } from '@/components/providers/session-provider'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { AuthErrorProvider } from '@/components/auth/AuthErrorProvider'
import './globals.css'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Simple Auth App',
  description: 'A simple authentication app built with Next.js, Firebase, and NextAuth',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <ErrorBoundary>
          <SessionProvider>
            <AuthErrorProvider
              enableSessionMonitoring={true}
              enableFormErrorBoundaries={true}
              maxErrorHistory={20}
            >
              <div className="min-h-screen bg-background">
                {children}
              </div>
            </AuthErrorProvider>
          </SessionProvider>
        </ErrorBoundary>
      </body>
    </html>
  )
}
