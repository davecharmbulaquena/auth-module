import type { NextAuthConfig } from 'next-auth'
// import { FirestoreAdapter } from '@auth/firebase-adapter'
import GoogleProvider from 'next-auth/providers/google'
import CredentialsProvider from 'next-auth/providers/credentials'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { auth } from './firebase'
import { getAuthErrorMessage } from './firebase'

// Validate required environment variables
if (!process.env.NEXTAUTH_SECRET) {
  throw new Error('NEXTAUTH_SECRET environment variable is required')
}

if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
  throw new Error('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET environment variables are required')
}

export const authOptions: NextAuthConfig = {
  // Use JWT strategy instead of database adapter for simplicity
  // adapter: FirestoreAdapter({
  //   apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY!,
  //   authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN!,
  //   projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!,
  // }),

  // Configure authentication providers
  providers: [
    // Google OAuth Provider
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      authorization: {
        params: {
          prompt: 'consent',
          access_type: 'offline',
          response_type: 'code',
        },
      },
    }),

    // Email/Password Credentials Provider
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
        if (!credentials?.email || !credentials?.password) {
          throw new Error('Email and password are required')
        }

        try {
          // Authenticate with Firebase Auth
          const userCredential = await signInWithEmailAndPassword(
            auth,
            credentials.email,
            credentials.password
          )

          const user = userCredential.user

          if (user) {
            return {
              id: user.uid,
              email: user.email,
              name: user.displayName,
              image: user.photoURL,
            }
          }

          return null
        } catch (error: any) {
          // Convert Firebase error to user-friendly message
          const errorMessage = getAuthErrorMessage(error.code)
          throw new Error(errorMessage)
        }
      },
    }),
  ],

  // Configure session strategy
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },

  // Configure JWT settings
  jwt: {
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },

  // Configure custom pages
  pages: {
    signIn: '/login',
    error: '/login', // Redirect errors to login page
  },

  // Configure callbacks
  callbacks: {
    // JWT callback - runs whenever a JWT is created, updated, or accessed
    async jwt({ token, user, account }) {
      // Initial sign in
      if (account && user) {
        token.accessToken = account.access_token
        token.provider = account.provider
        token.uid = user.id
      }

      return token
    },

    // Session callback - runs whenever a session is checked
    async session({ session, token }) {
      // Send properties to the client
      if (token) {
        session.user.id = token.uid as string
        session.user.provider = token.provider as string
        session.accessToken = token.accessToken as string
      }

      return session
    },

    // Redirect callback - controls where users are redirected after authentication
    async redirect({ url, baseUrl }) {
      // Allows relative callback URLs
      if (url.startsWith('/')) return `${baseUrl}${url}`
      
      // Allows callback URLs on the same origin
      if (new URL(url).origin === baseUrl) return url
      
      // Default redirect to dashboard
      return `${baseUrl}/dashboard`
    },

    // Sign in callback - controls whether a user is allowed to sign in
    async signIn({ user, account, profile }) {
      // Allow all sign-ins for now
      // You can add custom logic here to restrict access
      return true
    },
  },

  // Configure events
  events: {
    async signIn({ user, account, profile, isNewUser }) {
      console.log(`User signed in: ${user.email} via ${account?.provider}`)
    },
    async signOut() {
      console.log('User signed out')
    },
    async createUser({ user }) {
      console.log(`New user created: ${user.email}`)
    },
  },

  // Enable debug messages in development
  debug: process.env.NODE_ENV === 'development',

  // Configure security settings
  useSecureCookies: process.env.NODE_ENV === 'production',
  
  // Configure cookie settings
  cookies: {
    sessionToken: {
      name: 'next-auth.session-token',
      options: {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
      },
    },
  },
}

// Type augmentation for NextAuth
declare module 'next-auth' {
  interface Session {
    user: {
      id: string
      email: string
      name?: string | null
      image?: string | null
      provider?: string
    }
    accessToken?: string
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
