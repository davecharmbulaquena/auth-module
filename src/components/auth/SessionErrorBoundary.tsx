'use client'

import React, { Component, ErrorInfo, ReactNode } from 'react'
import { useSession, signOut } from 'next-auth/react'
import { Button } from '@/components/ui/Button'
import { SecureErrorHandler, ErrorCategory } from '@/lib/utils/error-handler'

interface Props {
  children: ReactNode
  fallback?: ReactNode
  onSessionError?: (error: Error, errorInfo: ErrorInfo) => void
  autoRecovery?: boolean
  maxRetries?: number
}

interface State {
  hasError: boolean
  error?: Error
  errorId?: string
  sessionState: 'loading' | 'authenticated' | 'unauthenticated' | 'error'
  retryCount: number
  isRecovering: boolean
  lastSessionCheck: number
}

/**
 * Session-specific error boundary that monitors session state
 * and handles session-related errors with automatic recovery
 */
export class SessionErrorBoundary extends Component<Props, State> {
  private sessionCheckInterval: NodeJS.Timeout | null = null
  private maxRetries: number

  constructor(props: Props) {
    super(props)
    this.maxRetries = props.maxRetries || 3
    this.state = {
      hasError: false,
      sessionState: 'loading',
      retryCount: 0,
      isRecovering: false,
      lastSessionCheck: Date.now(),
    }
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    const errorId = `session_${Date.now()}_${Math.random().toString(36).substring(2)}`
    
    return {
      hasError: true,
      error,
      errorId,
      sessionState: 'error',
    }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Create secure error for logging
    const secureError = SecureErrorHandler.createError(
      ErrorCategory.AUTHENTICATION,
      `Session error boundary caught: ${error.message}`,
      {
        componentStack: errorInfo.componentStack,
        errorStack: error.stack,
        sessionState: this.state.sessionState,
        retryCount: this.state.retryCount,
        lastSessionCheck: this.state.lastSessionCheck,
        userAgent: typeof window !== 'undefined' ? window.navigator.userAgent : 'unknown',
        url: typeof window !== 'undefined' ? window.location.href : 'unknown',
      }
    )

    // Call custom error handler if provided
    this.props.onSessionError?.(error, errorInfo)

    // Attempt automatic recovery if enabled
    if (this.props.autoRecovery && this.state.retryCount < this.maxRetries) {
      this.attemptAutoRecovery()
    }
  }

  componentDidMount() {
    // Start session monitoring
    this.startSessionMonitoring()
  }

  componentWillUnmount() {
    if (this.sessionCheckInterval) {
      clearInterval(this.sessionCheckInterval)
    }
  }

  /**
   * Start monitoring session state
   */
  startSessionMonitoring() {
    // Check session every 30 seconds
    this.sessionCheckInterval = setInterval(() => {
      this.checkSessionHealth()
    }, 30000)
  }

  /**
   * Check session health and detect issues
   */
  async checkSessionHealth() {
    try {
      const response = await fetch('/api/auth/session', {
        method: 'GET',
        credentials: 'include',
      })

      if (!response.ok) {
        throw new Error(`Session check failed: ${response.status}`)
      }

      const session = await response.json()
      
      this.setState({
        sessionState: session ? 'authenticated' : 'unauthenticated',
        lastSessionCheck: Date.now(),
      })

      // If we had an error but session is now valid, clear the error
      if (this.state.hasError && session) {
        this.setState({
          hasError: false,
          error: undefined,
          errorId: undefined,
          retryCount: 0,
        })
      }
    } catch (error) {
      console.warn('Session health check failed:', error)
      
      // If this is a new error, trigger error boundary
      if (!this.state.hasError) {
        this.setState({
          hasError: true,
          error: error instanceof Error ? error : new Error('Session health check failed'),
          errorId: `session_health_${Date.now()}_${Math.random().toString(36).substring(2)}`,
          sessionState: 'error',
        })
      }
    }
  }

  /**
   * Attempt automatic recovery
   */
  async attemptAutoRecovery() {
    this.setState({ isRecovering: true })

    try {
      // Wait a bit before retrying
      await new Promise(resolve => setTimeout(resolve, 2000))

      // Try to refresh the session
      const response = await fetch('/api/auth/session', {
        method: 'GET',
        credentials: 'include',
      })

      if (response.ok) {
        // Recovery successful
        this.setState({
          hasError: false,
          error: undefined,
          errorId: undefined,
          isRecovering: false,
          sessionState: 'authenticated',
        })
      } else {
        throw new Error('Session refresh failed')
      }
    } catch (error) {
      // Recovery failed, increment retry count
      this.setState(prevState => ({
        retryCount: prevState.retryCount + 1,
        isRecovering: false,
      }))
    }
  }

  /**
   * Manual recovery actions
   */
  handleManualRecovery = async () => {
    this.setState({ isRecovering: true })

    try {
      // Try to get a fresh session
      const response = await fetch('/api/auth/session', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-cache',
      })

      if (response.ok) {
        const session = await response.json()
        
        if (session) {
          // Session is valid, clear error
          this.setState({
            hasError: false,
            error: undefined,
            errorId: undefined,
            isRecovering: false,
            sessionState: 'authenticated',
            retryCount: 0,
          })
        } else {
          // No session, redirect to login
          window.location.href = `/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`
        }
      } else {
        throw new Error('Session validation failed')
      }
    } catch (error) {
      // Manual recovery failed
      this.setState({ isRecovering: false })
      
      // Force sign out and redirect
      try {
        await signOut({ 
          callbackUrl: `/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`,
          redirect: true,
        })
      } catch (signOutError) {
        // If signOut fails, force redirect
        window.location.href = `/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`
      }
    }
  }

  handleForceSignOut = async () => {
    try {
      await signOut({ 
        callbackUrl: '/login',
        redirect: true,
      })
    } catch (error) {
      // If signOut fails, force redirect
      window.location.href = '/login'
    }
  }

  handleRefresh = () => {
    window.location.reload()
  }

  render() {
    if (this.state.hasError) {
      // Custom fallback UI
      if (this.props.fallback) {
        return this.props.fallback
      }

      const canRetry = this.state.retryCount < this.maxRetries

      return (
        <div className="min-h-[300px] flex items-center justify-center bg-yellow-50 py-8 px-4 sm:px-6 lg:px-8">
          <div className="max-w-md w-full space-y-6">
            <div className="text-center">
              <div className="mx-auto h-10 w-10 text-yellow-500">
                <svg
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </div>
              <h3 className="mt-4 text-center text-lg font-medium text-gray-900">
                Session Issue Detected
              </h3>
              <p className="mt-2 text-center text-sm text-gray-600">
                There was a problem with your session. This might be due to network issues or session expiration.
              </p>
              {this.state.errorId && (
                <p className="mt-2 text-center text-xs text-gray-500">
                  Error ID: {this.state.errorId}
                </p>
              )}
              {this.state.retryCount > 0 && (
                <p className="mt-1 text-center text-xs text-gray-500">
                  Recovery attempt: {this.state.retryCount}/{this.maxRetries}
                </p>
              )}
            </div>

            {this.state.isRecovering ? (
              <div className="text-center">
                <div className="inline-flex items-center px-4 py-2 font-semibold leading-6 text-sm shadow rounded-md text-yellow-700 bg-yellow-100">
                  <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-yellow-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Recovering session...
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {canRetry && (
                  <Button
                    onClick={this.handleManualRecovery}
                    className="w-full"
                    variant="default"
                  >
                    Retry Session Recovery
                  </Button>
                )}
                
                <Button
                  onClick={this.handleRefresh}
                  className="w-full"
                  variant="secondary"
                >
                  Refresh Page
                </Button>
                
                <Button
                  onClick={this.handleForceSignOut}
                  className="w-full"
                  variant="destructive"
                >
                  Sign Out & Start Fresh
                </Button>
              </div>
            )}

            {process.env.NODE_ENV === 'development' && this.state.error && (
              <details className="mt-4 p-3 bg-yellow-100 border border-yellow-200 rounded-md">
                <summary className="text-sm font-medium text-yellow-800 cursor-pointer">
                  Development Session Details
                </summary>
                <div className="mt-2 text-xs text-yellow-700">
                  <p><strong>Session State:</strong> {this.state.sessionState}</p>
                  <p><strong>Last Check:</strong> {new Date(this.state.lastSessionCheck).toLocaleString()}</p>
                  <p><strong>Error:</strong> {this.state.error.message}</p>
                </div>
              </details>
            )}
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

/**
 * Hook-based session error handler for functional components
 */
export function useSessionErrorHandler() {
  const { data: session, status } = useSession()

  const handleSessionError = React.useCallback((error: Error) => {
    const secureError = SecureErrorHandler.createError(
      ErrorCategory.AUTHENTICATION,
      `Session hook error: ${error.message}`,
      {
        sessionStatus: status,
        hasSession: !!session,
        userAgent: typeof window !== 'undefined' ? window.navigator.userAgent : 'unknown',
        url: typeof window !== 'undefined' ? window.location.href : 'unknown',
      }
    )

    // In a real app, you might want to show a toast notification
    // or trigger a global error handler
    console.error('Session error:', secureError)
  }, [session, status])

  return { handleSessionError, session, status }
}
