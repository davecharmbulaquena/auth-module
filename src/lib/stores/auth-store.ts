import { create } from 'zustand'
import { devtools, persist } from 'zustand/middleware'

// Define the user interface
export interface User {
  id: string
  email: string
  name?: string | null
  image?: string | null
  provider?: string
  emailVerified?: boolean
}

// Define the authentication state interface
interface AuthState {
  // State
  user: User | null
  isLoading: boolean
  isAuthenticated: boolean
  error: string | null
  lastActivity: number | null

  // Actions
  setUser: (user: User | null) => void
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
  clearError: () => void
  updateLastActivity: () => void
  logout: () => void
  reset: () => void
}

// Initial state
const initialState = {
  user: null,
  isLoading: false,
  isAuthenticated: false,
  error: null,
  lastActivity: null,
}

// Create the authentication store
export const useAuthStore = create<AuthState>()(
  devtools(
    persist(
      (set, get) => ({
        ...initialState,

        // Set user and update authentication status
        setUser: (user: User | null) => {
          set(
            (state) => ({
              ...state,
              user,
              isAuthenticated: !!user,
              error: null, // Clear any previous errors
              lastActivity: user ? Date.now() : null,
            }),
            false,
            'setUser'
          )
        },

        // Set loading state
        setLoading: (isLoading: boolean) => {
          set(
            (state) => ({
              ...state,
              isLoading,
            }),
            false,
            'setLoading'
          )
        },

        // Set error state
        setError: (error: string | null) => {
          set(
            (state) => ({
              ...state,
              error,
              isLoading: false, // Stop loading when there's an error
            }),
            false,
            'setError'
          )
        },

        // Clear error state
        clearError: () => {
          set(
            (state) => ({
              ...state,
              error: null,
            }),
            false,
            'clearError'
          )
        },

        // Update last activity timestamp
        updateLastActivity: () => {
          const { isAuthenticated } = get()
          if (isAuthenticated) {
            set(
              (state) => ({
                ...state,
                lastActivity: Date.now(),
              }),
              false,
              'updateLastActivity'
            )
          }
        },

        // Logout user
        logout: () => {
          set(
            () => ({
              ...initialState,
            }),
            false,
            'logout'
          )
        },

        // Reset store to initial state
        reset: () => {
          set(
            () => ({
              ...initialState,
            }),
            false,
            'reset'
          )
        },
      }),
      {
        name: 'auth-store', // Storage key
        partialize: (state) => ({
          // Only persist user data and last activity
          user: state.user,
          lastActivity: state.lastActivity,
        }),
        version: 1,
        migrate: (persistedState: any, version: number) => {
          // Handle store migrations if needed
          if (version === 0) {
            // Migration from version 0 to 1
            return {
              ...persistedState,
              lastActivity: null,
            }
          }
          return persistedState
        },
      }
    ),
    {
      name: 'auth-store', // DevTools name
      enabled: process.env.NODE_ENV === 'development',
    }
  )
)

// Selectors for common use cases
export const useUser = () => useAuthStore((state) => state.user)
export const useIsAuthenticated = () => useAuthStore((state) => state.isAuthenticated)
export const useIsLoading = () => useAuthStore((state) => state.isLoading)
export const useAuthError = () => useAuthStore((state) => state.error)

// Helper hooks for authentication actions
export const useAuthActions = () => {
  const setUser = useAuthStore((state) => state.setUser)
  const setLoading = useAuthStore((state) => state.setLoading)
  const setError = useAuthStore((state) => state.setError)
  const clearError = useAuthStore((state) => state.clearError)
  const updateLastActivity = useAuthStore((state) => state.updateLastActivity)
  const logout = useAuthStore((state) => state.logout)
  const reset = useAuthStore((state) => state.reset)

  return {
    setUser,
    setLoading,
    setError,
    clearError,
    updateLastActivity,
    logout,
    reset,
  }
}

// Helper function to check if session is expired (24 hours)
export const useIsSessionExpired = () => {
  const lastActivity = useAuthStore((state) => state.lastActivity)
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)

  if (!isAuthenticated || !lastActivity) return false

  const SESSION_TIMEOUT = 24 * 60 * 60 * 1000 // 24 hours in milliseconds
  return Date.now() - lastActivity > SESSION_TIMEOUT
}

// Helper function to get time until session expires
export const useSessionTimeRemaining = () => {
  const lastActivity = useAuthStore((state) => state.lastActivity)
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)

  if (!isAuthenticated || !lastActivity) return 0

  const SESSION_TIMEOUT = 24 * 60 * 60 * 1000 // 24 hours in milliseconds
  const timeRemaining = SESSION_TIMEOUT - (Date.now() - lastActivity)
  return Math.max(0, timeRemaining)
}
