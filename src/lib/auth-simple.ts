import NextAuth from 'next-auth'
import GoogleProvider from 'next-auth/providers/google'
import CredentialsProvider from 'next-auth/providers/credentials'
import { UserService } from '@/lib/user-service'
import {
  securityLogger,
  SecurityEventType,
  logAuthSuccess,
  logAuthFailure,
  logSessionEvent
} from './utils/security-logger'
import {
  auditTrail,
  AuditEventType,
  logUserLogin,
  logUserLogout
} from './utils/audit-trail'

// Validate required environment variables
if (!process.env.NEXTAUTH_SECRET) {
  throw new Error('NEXTAUTH_SECRET environment variable is required')
}

if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
  throw new Error('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET environment variables are required')
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  // Configure authentication providers
  providers: [
    // Google OAuth Provider
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      authorization: {
        params: {
          prompt: "consent",
          access_type: "offline",
          response_type: "code"
        }
      },
      profile(profile) {
        console.log('🔍 Google profile received:', profile)
        return {
          id: profile.sub,
          name: profile.name,
          email: profile.email,
          image: profile.picture,
          emailVerified: profile.email_verified
        }
      }
    }),

    // Email/Password Credentials Provider (simplified)
    CredentialsProvider({
      id: 'credentials',
      name: 'Email and Password',
      credentials: {
        email: {
          label: 'Email',
          type: 'email',
          placeholder: 'your@email.com',
        },
        password: {
          label: 'Password',
          type: 'password',
          placeholder: 'Your password',
        },
      },
      async authorize(credentials: any) {
        console.log('🔐 Authorize called with:', { email: credentials?.email, hasPassword: !!credentials?.password })

        if (!credentials?.email || !credentials?.password) {
          console.log('❌ Missing credentials')
          return null
        }

        // Debug: Check all users
        const allUsers = UserService.getAllUsers()
        console.log('👥 All users in system:', allUsers.map(u => ({ id: u.id, email: u.email, name: u.name })))

        // Verify user credentials using UserService
        const user = UserService.verifyCredentials(
          credentials.email,
          credentials.password
        )

        console.log('🔍 Verification result:', {
          email: credentials.email,
          userFound: !!user,
          userId: user?.id
        })

        if (user) {
          console.log('✅ User authenticated:', { id: user.id, email: user.email, name: user.name })
          return {
            id: user.id,
            email: user.email,
            name: user.name,
          }
        }

        console.log('❌ Authentication failed for:', credentials.email)
        return null
      },
    }),
  ],

  // Configure session strategy with enhanced security
  session: {
    strategy: 'jwt',
    maxAge: 24 * 60 * 60, // 24 hours (reduced from 30 days for security)
    updateAge: 60 * 60, // Update session every hour
  },

  // Configure JWT settings with enhanced security
  jwt: {
    maxAge: 24 * 60 * 60, // 24 hours
    // Encryption is enabled by default in NextAuth v5
  },

  // Enhanced security configuration
  useSecureCookies: process.env.NODE_ENV === 'production',

  // CSRF protection is enabled by default in NextAuth v5
  // Additional security headers and cookie settings
  cookies: {
    sessionToken: {
      name: process.env.NODE_ENV === 'production' ? '__Secure-next-auth.session-token' : 'next-auth.session-token',
      options: {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
        domain: process.env.NODE_ENV === 'production' ? process.env.NEXTAUTH_URL?.replace(/https?:\/\//, '') : undefined,
      },
    },
    callbackUrl: {
      name: process.env.NODE_ENV === 'production' ? '__Secure-next-auth.callback-url' : 'next-auth.callback-url',
      options: {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
      },
    },
    csrfToken: {
      name: process.env.NODE_ENV === 'production' ? '__Host-next-auth.csrf-token' : 'next-auth.csrf-token',
      options: {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
      },
    },
  },

  // Configure custom pages
  pages: {
    signIn: '/login',
    error: '/login',
  },

  // Configure callbacks with enhanced security
  callbacks: {
    async jwt({ token, user, account, trigger }) {
      // Handle initial sign in
      if (account && user) {
        token.accessToken = account.access_token
        token.provider = account.provider
        token.uid = user.id
        token.iat = Math.floor(Date.now() / 1000) // Issued at time
        token.sessionId = crypto.randomUUID() // Unique session identifier
      }

      // Handle token refresh/update
      if (trigger === 'update') {
        // Refresh session data if needed
        token.iat = Math.floor(Date.now() / 1000)
      }

      // Add security metadata
      token.lastActivity = Math.floor(Date.now() / 1000)

      return token
    },

    async session({ session, token, trigger }) {
      if (token) {
        session.user.id = token.uid as string
        session.user.provider = token.provider as string
        // Note: NextAuth Session doesn't have sessionId or lastActivity property

        // Check for session timeout (24 hours of inactivity)
        const now = Math.floor(Date.now() / 1000)
        const maxInactivity = 24 * 60 * 60 // 24 hours

        if (now - (token.lastActivity as number) > maxInactivity) {
          // Session expired due to inactivity - redirect to sign out
          throw new Error('Session expired due to inactivity')
        }
      }
      return session
    },

    async redirect({ url, baseUrl }) {
      // Enhanced redirect validation to prevent open redirects
      try {
        // Allow relative URLs
        if (url.startsWith('/')) {
          return `${baseUrl}${url}`
        }

        // Allow same-origin URLs
        const urlObj = new URL(url)
        const baseUrlObj = new URL(baseUrl)

        if (urlObj.origin === baseUrlObj.origin) {
          return url
        }

        // For OAuth callbacks, allow specific trusted domains
        const trustedDomains = [
          'accounts.google.com',
          'oauth.google.com',
        ]

        if (trustedDomains.includes(urlObj.hostname)) {
          return url
        }

        // Default to dashboard for any other URLs
        return `${baseUrl}/dashboard`
      } catch (error) {
        // If URL parsing fails, default to dashboard
        return `${baseUrl}/dashboard`
      }
    },

    async signIn({ user, account, profile, email, credentials }) {
      // Simplified sign-in validation to fix login issues
      console.log('🔐 SignIn callback triggered:', {
        provider: account?.provider,
        userEmail: user?.email || profile?.email,
        accountType: account?.type
      })

      // For Google OAuth, just basic validation
      if (account?.provider === 'google') {
        if (!profile?.email) {
          console.warn('❌ Google sign-in rejected: no email provided')
          return false
        }
        console.log('✅ Google sign-in allowed for:', profile.email)
        return true
      }

      // For credentials, allow through (validation happens in authorize)
      if (account?.provider === 'credentials') {
        console.log('✅ Credentials sign-in allowed')
        return true
      }

      console.log('✅ Other provider sign-in allowed')
      return true
    },
  },

  // Enable debug messages in development
  debug: process.env.NODE_ENV === 'development',
})

// Export the auth configuration for backward compatibility
export const authOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
    CredentialsProvider({
      id: 'credentials',
      name: 'Email and Password',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials: any) {
        if (!credentials?.email || !credentials?.password) {
          return null
        }

        // Verify user credentials using UserService
        const user = UserService.verifyCredentials(
          credentials.email,
          credentials.password
        )

        if (user) {
          return {
            id: user.id,
            email: user.email,
            name: user.name,
          }
        }

        return null
      },
    }),
  ],
  session: { strategy: 'jwt' as const },
  pages: { signIn: '/login' },
}

// Extend NextAuth types
declare module 'next-auth' {
  interface Session {
    user: {
      id: string
      email: string
      name?: string | null
      image?: string | null
      provider?: string
    }
  }

  interface User {
    id: string
    provider?: string
  }
}

declare module '@auth/core/jwt' {
  interface JWT {
    uid?: string
    provider?: string
    accessToken?: string
  }
}
