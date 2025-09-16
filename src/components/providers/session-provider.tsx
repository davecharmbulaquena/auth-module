'use client'

import { SessionProvider as NextAuthSessionProvider } from 'next-auth/react'
import { useSession } from 'next-auth/react'
import { useEffect } from 'react'
import { useAuthStore } from '@/lib/stores/auth-store'
import type { Session } from 'next-auth'

// Props for the session provider wrapper
interface SessionProviderProps {
  children: React.ReactNode
  session?: Session | null
}

// Component to sync NextAuth session with Zustand store
function SessionSync() {
  const { data: session, status } = useSession()
  const { setUser, setLoading, updateLastActivity } = useAuthStore()

  useEffect(() => {
    // Update loading state based on session status
    setLoading(status === 'loading')

    // Sync user data when session changes
    if (status === 'authenticated' && session?.user) {
      setUser({
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
        image: session.user.image,
        provider: session.user.provider,
        emailVerified: true, // NextAuth handles verification
      })
      updateLastActivity()
    } else if (status === 'unauthenticated') {
      setUser(null)
    }
  }, [session, status, setUser, setLoading, updateLastActivity])

  // Update activity on user interaction
  useEffect(() => {
    const handleUserActivity = () => {
      if (status === 'authenticated') {
        updateLastActivity()
      }
    }

    // Listen for user activity events
    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart', 'click']
    
    events.forEach(event => {
      document.addEventListener(event, handleUserActivity, { passive: true })
    })

    return () => {
      events.forEach(event => {
        document.removeEventListener(event, handleUserActivity)
      })
    }
  }, [status, updateLastActivity])

  return null
}

// Main session provider wrapper component
export function SessionProvider({ children, session }: SessionProviderProps) {
  return (
    <NextAuthSessionProvider 
      session={session}
      // Refetch session every 5 minutes
      refetchInterval={5 * 60}
      // Refetch session when window gains focus
      refetchOnWindowFocus={true}
      // Refetch session when coming back online
      refetchWhenOffline={false}
    >
      <SessionSync />
      {children}
    </NextAuthSessionProvider>
  )
}

// Export for convenience
export default SessionProvider
