import { initializeApp, getApps, getApp } from 'firebase/app'
import { getAuth, Auth } from 'firebase/auth'

// Firebase configuration from environment variables
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
}

// Validate required environment variables
const requiredEnvVars = [
  'NEXT_PUBLIC_FIREBASE_API_KEY',
  'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
  'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
] as const

for (const envVar of requiredEnvVars) {
  if (!process.env[envVar]) {
    throw new Error(`Missing required environment variable: ${envVar}`)
  }
}

// Initialize Firebase app (singleton pattern)
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp()

// Initialize Firebase Auth
const auth: Auth = getAuth(app)

// Export Firebase instances
export { app, auth }

// Export Firebase configuration for debugging (development only)
export const getFirebaseConfig = () => {
  if (process.env.NODE_ENV === 'development') {
    return {
      ...firebaseConfig,
      // Mask sensitive values in development logs
      apiKey: firebaseConfig.apiKey ? `${firebaseConfig.apiKey.slice(0, 8)}...` : undefined,
    }
  }
  return null
}

// Helper function to check if Firebase is properly configured
export const isFirebaseConfigured = (): boolean => {
  return requiredEnvVars.every(envVar => !!process.env[envVar])
}

// Firebase Auth error codes mapping for user-friendly messages
export const getAuthErrorMessage = (errorCode: string): string => {
  const errorMessages: Record<string, string> = {
    'auth/user-not-found': 'Invalid email or password',
    'auth/wrong-password': 'Invalid email or password',
    'auth/invalid-email': 'Please enter a valid email address',
    'auth/user-disabled': 'This account has been disabled',
    'auth/too-many-requests': 'Too many attempts. Please try again later',
    'auth/operation-not-allowed': 'This sign-in method is not enabled',
    'auth/weak-password': 'Password should be at least 6 characters',
    'auth/email-already-in-use': 'An account with this email already exists',
    'auth/invalid-credential': 'Invalid email or password',
    'auth/account-exists-with-different-credential': 'An account already exists with the same email address but different sign-in credentials',
    'auth/credential-already-in-use': 'This credential is already associated with a different user account',
    'auth/popup-closed-by-user': 'Sign-in was cancelled',
    'auth/popup-blocked': 'Sign-in popup was blocked by the browser',
    'auth/cancelled-popup-request': 'Sign-in was cancelled',
    'auth/network-request-failed': 'Network error. Please check your connection and try again',
  }

  return errorMessages[errorCode] || 'An unexpected error occurred. Please try again'
}

// Type definitions for Firebase Auth user
export interface FirebaseUser {
  uid: string
  email: string | null
  displayName: string | null
  photoURL: string | null
  emailVerified: boolean
  providerId: string
}

// Helper function to convert Firebase User to our app's user format
export const formatFirebaseUser = (user: any): FirebaseUser | null => {
  if (!user) return null

  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    emailVerified: user.emailVerified,
    providerId: user.providerData?.[0]?.providerId || 'password',
  }
}
