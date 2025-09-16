'use client'

import React, { ReactNode, createContext, useContext, useState, useCallback } from 'react'
import { AuthErrorBoundary } from './AuthErrorBoundary'
import { SessionErrorBoundary } from './SessionErrorBoundary'
import { FormErrorBoundary } from './FormErrorBoundary'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { SecureErrorHandler, ErrorCategory } from '@/lib/utils/error-handler'

interface AuthErrorContextType {
  reportError: (error: Error, context?: Record<string, any>) => void
  clearErrors: () => void
  errorHistory: Array<{
    id: string
    error: Error
    timestamp: number
    context?: Record<string, any>
  }>
}

const AuthErrorContext = createContext<AuthErrorContextType | null>(null)

interface AuthErrorProviderProps {
  children: ReactNode
  enableSessionMonitoring?: boolean
  enableFormErrorBoundaries?: boolean
  maxErrorHistory?: number
}

/**
 * Comprehensive error provider for authentication flows
 * Provides layered error boundaries and centralized error reporting
 */
export function AuthErrorProvider({
  children,
  enableSessionMonitoring = true,
  enableFormErrorBoundaries = true,
  maxErrorHistory = 10,
}: AuthErrorProviderProps) {
  const [errorHistory, setErrorHistory] = useState<Array<{
    id: string
    error: Error
    timestamp: number
    context?: Record<string, any>
  }>>([])

  const reportError = useCallback((error: Error, context?: Record<string, any>) => {
    const errorEntry = {
      id: `error_${Date.now()}_${Math.random().toString(36).substring(2)}`,
      error,
      timestamp: Date.now(),
      context,
    }

    // Add to error history
    setErrorHistory(prev => {
      const newHistory = [errorEntry, ...prev].slice(0, maxErrorHistory)
      return newHistory
    })

    // Create secure error for logging
    const secureError = SecureErrorHandler.createError(
      ErrorCategory.AUTHENTICATION,
      `Auth error reported: ${error.message}`,
      {
        ...context,
        errorId: errorEntry.id,
        userAgent: typeof window !== 'undefined' ? window.navigator.userAgent : 'unknown',
        url: typeof window !== 'undefined' ? window.location.href : 'unknown',
      }
    )

    // Log to console in development
    if (process.env.NODE_ENV === 'development') {
      console.error('Auth Error Reported:', secureError)
    }
  }, [maxErrorHistory])

  const clearErrors = useCallback(() => {
    setErrorHistory([])
  }, [])

  const contextValue: AuthErrorContextType = {
    reportError,
    clearErrors,
    errorHistory,
  }

  // Build the error boundary stack
  let content = children

  // Wrap with form error boundaries if enabled
  if (enableFormErrorBoundaries) {
    content = (
      <FormErrorBoundaryWrapper>
        {content}
      </FormErrorBoundaryWrapper>
    )
  }

  // Wrap with session error boundary if enabled
  if (enableSessionMonitoring) {
    content = (
      <SessionErrorBoundary
        autoRecovery={true}
        maxRetries={3}
        onSessionError={(error, errorInfo) => {
          reportError(error, {
            type: 'session_error',
            componentStack: errorInfo.componentStack,
          })
        }}
      >
        {content}
      </SessionErrorBoundary>
    )
  }

  // Wrap with auth error boundary
  content = (
    <AuthErrorBoundary
      showSignOutOption={true}
      onError={(error, errorInfo) => {
        reportError(error, {
          type: 'auth_error',
          componentStack: errorInfo.componentStack,
        })
      }}
    >
      {content}
    </AuthErrorBoundary>
  )

  // Wrap with general error boundary as the outermost layer
  content = (
    <ErrorBoundary
      onError={(error, errorInfo) => {
        reportError(error, {
          type: 'general_error',
          componentStack: errorInfo.componentStack,
        })
      }}
    >
      {content}
    </ErrorBoundary>
  )

  return (
    <AuthErrorContext.Provider value={contextValue}>
      {content}
    </AuthErrorContext.Provider>
  )
}

/**
 * Form error boundary wrapper that automatically detects form types
 */
function FormErrorBoundaryWrapper({ children }: { children: ReactNode }) {
  const [currentFormType, setCurrentFormType] = useState<'login' | 'register' | 'forgot-password' | 'reset-password' | 'profile'>('login')

  // Detect form type based on current URL
  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      const pathname = window.location.pathname
      
      if (pathname.includes('/login')) {
        setCurrentFormType('login')
      } else if (pathname.includes('/register')) {
        setCurrentFormType('register')
      } else if (pathname.includes('/forgot-password')) {
        setCurrentFormType('forgot-password')
      } else if (pathname.includes('/reset-password')) {
        setCurrentFormType('reset-password')
      } else if (pathname.includes('/profile')) {
        setCurrentFormType('profile')
      }
    }
  }, [])

  return (
    <FormErrorBoundary
      formType={currentFormType}
      onError={(error, errorInfo) => {
        // Report to context if available
        const context = useAuthErrorContext()
        context?.reportError(error, {
          type: 'form_error',
          formType: currentFormType,
          componentStack: errorInfo.componentStack,
        })
      }}
      onRetry={() => {
        // Custom retry logic can be added here
        console.log(`Retrying ${currentFormType} form`)
      }}
    >
      {children}
    </FormErrorBoundary>
  )
}

/**
 * Hook to access auth error context
 */
export function useAuthErrorContext(): AuthErrorContextType {
  const context = useContext(AuthErrorContext)
  if (!context) {
    throw new Error('useAuthErrorContext must be used within an AuthErrorProvider')
  }
  return context
}

/**
 * Hook for reporting authentication errors
 */
export function useAuthErrorReporting() {
  const { reportError, clearErrors, errorHistory } = useAuthErrorContext()

  const reportAuthError = useCallback((
    error: Error | string,
    category: ErrorCategory = ErrorCategory.AUTHENTICATION,
    context?: Record<string, any>
  ) => {
    const errorObj = typeof error === 'string' ? new Error(error) : error
    reportError(errorObj, { category, ...context })
  }, [reportError])

  const reportFormError = useCallback((
    error: Error | string,
    formType: string,
    context?: Record<string, any>
  ) => {
    const errorObj = typeof error === 'string' ? new Error(error) : error
    reportError(errorObj, { 
      category: ErrorCategory.VALIDATION,
      formType,
      ...context 
    })
  }, [reportError])

  const reportNetworkError = useCallback((
    error: Error | string,
    endpoint?: string,
    context?: Record<string, any>
  ) => {
    const errorObj = typeof error === 'string' ? new Error(error) : error
    reportError(errorObj, { 
      category: ErrorCategory.NETWORK_ERROR,
      endpoint,
      ...context 
    })
  }, [reportError])

  return {
    reportAuthError,
    reportFormError,
    reportNetworkError,
    clearErrors,
    errorHistory,
    hasErrors: errorHistory.length > 0,
    latestError: errorHistory[0] || null,
  }
}

/**
 * Error recovery utilities
 */
export const AuthErrorRecovery = {
  /**
   * Attempt to recover from authentication errors
   */
  async recoverFromAuthError(error: Error): Promise<boolean> {
    try {
      // Try to refresh the session
      const response = await fetch('/api/auth/session', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-cache',
      })

      if (response.ok) {
        const session = await response.json()
        return !!session
      }

      return false
    } catch (recoveryError) {
      console.error('Auth recovery failed:', recoveryError)
      return false
    }
  },

  /**
   * Attempt to recover from network errors
   */
  async recoverFromNetworkError(originalRequest: () => Promise<any>): Promise<any> {
    // Wait a bit before retrying
    await new Promise(resolve => setTimeout(resolve, 1000))

    try {
      return await originalRequest()
    } catch (retryError) {
      throw new Error(`Network recovery failed: ${retryError instanceof Error ? retryError.message : String(retryError)}`)
    }
  },

  /**
   * Clear all stored error states
   */
  clearAllErrors() {
    // Clear any stored error states in localStorage
    if (typeof window !== 'undefined') {
      const keys = Object.keys(localStorage).filter(key => key.startsWith('auth_error_'))
      keys.forEach(key => localStorage.removeItem(key))
    }
  },
}

/**
 * Error monitoring utilities
 */
export const AuthErrorMonitoring = {
  /**
   * Get error statistics
   */
  getErrorStats(errorHistory: Array<{ error: Error; timestamp: number; context?: Record<string, any> }>) {
    const now = Date.now()
    const oneHour = 60 * 60 * 1000
    const oneDay = 24 * oneHour

    const recentErrors = errorHistory.filter(e => now - e.timestamp < oneHour)
    const dailyErrors = errorHistory.filter(e => now - e.timestamp < oneDay)

    const errorTypes = errorHistory.reduce((acc, e) => {
      const type = e.context?.category || 'unknown'
      acc[type] = (acc[type] || 0) + 1
      return acc
    }, {} as Record<string, number>)

    return {
      total: errorHistory.length,
      recentCount: recentErrors.length,
      dailyCount: dailyErrors.length,
      errorTypes,
      mostCommonError: Object.entries(errorTypes).sort(([,a], [,b]) => b - a)[0]?.[0] || 'none',
    }
  },

  /**
   * Check if error rate is concerning
   */
  isErrorRateConcerning(errorHistory: Array<{ timestamp: number }>) {
    const now = Date.now()
    const fiveMinutes = 5 * 60 * 1000
    const recentErrors = errorHistory.filter(e => now - e.timestamp < fiveMinutes)
    
    // More than 5 errors in 5 minutes is concerning
    return recentErrors.length > 5
  },
}
