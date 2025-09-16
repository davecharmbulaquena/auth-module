'use client'

import React, { Component, ErrorInfo, ReactNode } from 'react'
import { signOut } from 'next-auth/react'
import { Button } from '@/components/ui/Button'
import { SecureErrorHandler, ErrorCategory } from '@/lib/utils/error-handler'

interface Props {
  children: ReactNode
  fallback?: ReactNode
  onError?: (error: Error, errorInfo: ErrorInfo) => void
  showSignOutOption?: boolean
  redirectOnError?: string
}

interface State {
  hasError: boolean
  error?: Error
  errorId?: string
  errorCategory?: ErrorCategory
  retryCount: number
  isRecovering: boolean
}

/**
 * Authentication-specific error boundary that handles auth-related errors
 * with appropriate recovery strategies
 */
export class AuthErrorBoundary extends Component<Props, State> {
  private maxRetries = 3
  private retryTimeout: NodeJS.Timeout | null = null

  constructor(props: Props) {
    super(props)
    this.state = { 
      hasError: false, 
      retryCount: 0,
      isRecovering: false,
    }
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    // Categorize the error
    const errorCategory = AuthErrorBoundary.categorizeAuthError(error)
    const errorId = `auth_${Date.now()}_${Math.random().toString(36).substring(2)}`
    
    return {
      hasError: true,
      error,
      errorId,
      errorCategory,
    }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Create secure error for logging
    const secureError = SecureErrorHandler.createError(
      this.state.errorCategory || ErrorCategory.AUTHENTICATION,
      `Authentication error boundary caught: ${error.message}`,
      {
        componentStack: errorInfo.componentStack,
        errorStack: error.stack,
        retryCount: this.state.retryCount,
        userAgent: typeof window !== 'undefined' ? window.navigator.userAgent : 'unknown',
        url: typeof window !== 'undefined' ? window.location.href : 'unknown',
      }
    )

    // Call custom error handler if provided
    this.props.onError?.(error, errorInfo)
  }

  /**
   * Categorize authentication errors for appropriate handling
   */
  static categorizeAuthError(error: Error): ErrorCategory {
    const message = error.message.toLowerCase()
    
    if (message.includes('session') || message.includes('token')) {
      return ErrorCategory.AUTHENTICATION
    }
    
    if (message.includes('permission') || message.includes('unauthorized')) {
      return ErrorCategory.AUTHORIZATION
    }
    
    if (message.includes('network') || message.includes('fetch')) {
      return ErrorCategory.NETWORK_ERROR
    }
    
    if (message.includes('rate') || message.includes('limit')) {
      return ErrorCategory.RATE_LIMIT
    }
    
    return ErrorCategory.SERVER_ERROR
  }

  /**
   * Determine recovery strategy based on error category
   */
  getRecoveryStrategy(): {
    canRetry: boolean
    requiresSignOut: boolean
    showManualActions: boolean
    message: string
    actions: Array<{ label: string; action: () => void; variant?: 'default' | 'secondary' | 'destructive' }>
  } {
    const { errorCategory, retryCount } = this.state
    const canRetry = retryCount < this.maxRetries

    switch (errorCategory) {
      case ErrorCategory.AUTHENTICATION:
        return {
          canRetry: false,
          requiresSignOut: true,
          showManualActions: true,
          message: 'Your session has expired or is invalid. Please sign in again.',
          actions: [
            {
              label: 'Sign Out & Retry',
              action: this.handleSignOutAndRetry,
              variant: 'default',
            },
            {
              label: 'Refresh Page',
              action: this.handleRefresh,
              variant: 'secondary',
            },
          ],
        }

      case ErrorCategory.AUTHORIZATION:
        return {
          canRetry: false,
          requiresSignOut: false,
          showManualActions: true,
          message: 'You do not have permission to access this resource.',
          actions: [
            {
              label: 'Go to Dashboard',
              action: () => window.location.href = '/dashboard',
              variant: 'default',
            },
            {
              label: 'Sign Out',
              action: this.handleSignOut,
              variant: 'secondary',
            },
          ],
        }

      case ErrorCategory.NETWORK_ERROR:
        return {
          canRetry: canRetry,
          requiresSignOut: false,
          showManualActions: true,
          message: 'Network connection error. Please check your internet connection.',
          actions: [
            ...(canRetry ? [{
              label: 'Retry',
              action: this.handleRetry,
              variant: 'default' as const,
            }] : []),
            {
              label: 'Refresh Page',
              action: this.handleRefresh,
              variant: 'secondary',
            },
          ],
        }

      case ErrorCategory.RATE_LIMIT:
        return {
          canRetry: false,
          requiresSignOut: false,
          showManualActions: true,
          message: 'Too many requests. Please wait a moment before trying again.',
          actions: [
            {
              label: 'Wait & Retry',
              action: this.handleDelayedRetry,
              variant: 'default',
            },
          ],
        }

      default:
        return {
          canRetry: canRetry,
          requiresSignOut: false,
          showManualActions: true,
          message: 'An unexpected error occurred. Please try again.',
          actions: [
            ...(canRetry ? [{
              label: 'Retry',
              action: this.handleRetry,
              variant: 'default' as const,
            }] : []),
            {
              label: 'Refresh Page',
              action: this.handleRefresh,
              variant: 'secondary',
            },
            ...(this.props.showSignOutOption ? [{
              label: 'Sign Out',
              action: this.handleSignOut,
              variant: 'destructive' as const,
            }] : []),
          ],
        }
    }
  }

  handleRetry = () => {
    this.setState(prevState => ({
      hasError: false,
      error: undefined,
      errorId: undefined,
      errorCategory: undefined,
      retryCount: prevState.retryCount + 1,
      isRecovering: true,
    }))

    // Reset recovering state after a short delay
    setTimeout(() => {
      this.setState({ isRecovering: false })
    }, 1000)
  }

  handleDelayedRetry = () => {
    this.setState({ isRecovering: true })
    
    // Wait 5 seconds before retrying
    this.retryTimeout = setTimeout(() => {
      this.handleRetry()
    }, 5000)
  }

  handleRefresh = () => {
    if (typeof window !== 'undefined') {
      window.location.reload()
    }
  }

  handleSignOut = async () => {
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

  handleSignOutAndRetry = async () => {
    try {
      await signOut({ 
        callbackUrl: window.location.pathname,
        redirect: true,
      })
    } catch (error) {
      // If signOut fails, force redirect
      window.location.href = `/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`
    }
  }

  componentWillUnmount() {
    if (this.retryTimeout) {
      clearTimeout(this.retryTimeout)
    }
  }

  render() {
    if (this.state.hasError) {
      // Custom fallback UI
      if (this.props.fallback) {
        return this.props.fallback
      }

      const recovery = this.getRecoveryStrategy()

      // Show recovery UI
      return (
        <div className="min-h-[400px] flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
          <div className="max-w-md w-full space-y-8">
            <div className="text-center">
              <div className="mx-auto h-12 w-12 text-red-500">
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
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"
                  />
                </svg>
              </div>
              <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
                Authentication Error
              </h2>
              <p className="mt-2 text-center text-sm text-gray-600">
                {recovery.message}
              </p>
              {this.state.errorId && (
                <p className="mt-2 text-center text-xs text-gray-500">
                  Error ID: {this.state.errorId}
                </p>
              )}
              {this.state.retryCount > 0 && (
                <p className="mt-1 text-center text-xs text-gray-500">
                  Retry attempt: {this.state.retryCount}/{this.maxRetries}
                </p>
              )}
            </div>

            {this.state.isRecovering ? (
              <div className="text-center">
                <div className="inline-flex items-center px-4 py-2 font-semibold leading-6 text-sm shadow rounded-md text-blue-500 bg-blue-100">
                  <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-blue-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Recovering...
                </div>
              </div>
            ) : (
              <div className="mt-8 space-y-4">
                {recovery.actions.map((action, index) => (
                  <Button
                    key={index}
                    onClick={action.action}
                    className="w-full"
                    variant={action.variant || 'default'}
                  >
                    {action.label}
                  </Button>
                ))}
              </div>
            )}

            {process.env.NODE_ENV === 'development' && this.state.error && (
              <details className="mt-4 p-4 bg-red-50 border border-red-200 rounded-md">
                <summary className="text-sm font-medium text-red-800 cursor-pointer">
                  Development Error Details
                </summary>
                <pre className="mt-2 text-xs text-red-700 whitespace-pre-wrap">
                  {this.state.error.stack}
                </pre>
              </details>
            )}
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
