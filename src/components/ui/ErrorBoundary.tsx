'use client'

import React, { Component, ErrorInfo, ReactNode } from 'react'
import { Button } from './Button'

interface Props {
  children: ReactNode
  fallback?: ReactNode
  onError?: (error: Error, errorInfo: ErrorInfo) => void
}

interface State {
  hasError: boolean
  error?: Error
  errorId?: string
}

/**
 * Error boundary component that catches JavaScript errors and displays
 * a generic error message without revealing sensitive information
 */
export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(error: Error): State {
    // Generate a unique error ID for tracking
    const errorId = `ui_${Date.now()}_${Math.random().toString(36).substring(2)}`
    
    return {
      hasError: true,
      error,
      errorId,
    }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Log error securely (detailed logging for internal use)
    const logEntry = {
      errorId: this.state.errorId,
      message: error.message,
      stack: error.stack,
      componentStack: errorInfo.componentStack,
      timestamp: new Date().toISOString(),
      userAgent: typeof window !== 'undefined' ? window.navigator.userAgent : 'unknown',
      url: typeof window !== 'undefined' ? window.location.href : 'unknown',
    }

    // In production, send this to a logging service
    console.error('🚨 UI Error Boundary:', logEntry)

    // Call custom error handler if provided
    this.props.onError?.(error, errorInfo)
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: undefined, errorId: undefined })
  }

  handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload()
    }
  }

  render() {
    if (this.state.hasError) {
      // Custom fallback UI
      if (this.props.fallback) {
        return this.props.fallback
      }

      // Default error UI
      return (
        <div className="min-h-screen flex items-center justify-center bg-red-50 py-12 px-4 sm:px-6 lg:px-8">
          <div className="max-w-md w-full space-y-8">
            <div className="text-center">
              <div className="mx-auto h-16 w-16 text-red-500 bg-red-100 rounded-full flex items-center justify-center">
                <svg
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-8 w-8"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"
                  />
                </svg>
              </div>
              <h2 className="mt-6 text-center text-3xl font-extrabold text-red-900">
                Something went wrong
              </h2>
              <p className="mt-2 text-center text-sm text-red-700 font-medium">
                We encountered an unexpected error. Please try again.
              </p>
              {this.state.errorId && (
                <p className="mt-2 text-center text-xs text-gray-500">
                  Error ID: {this.state.errorId}
                </p>
              )}
            </div>

            <div className="mt-8 space-y-4">
              <Button
                onClick={this.handleRetry}
                className="w-full"
                variant="default"
              >
                Try Again
              </Button>
              
              <Button
                onClick={this.handleReload}
                className="w-full"
                variant="secondary"
              >
                Reload Page
              </Button>
            </div>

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

/**
 * Hook-based error boundary for functional components
 */
export function useErrorHandler() {
  return (error: Error, errorInfo?: ErrorInfo) => {
    // Generate error ID
    const errorId = `hook_${Date.now()}_${Math.random().toString(36).substring(2)}`
    
    // Log error securely
    const logEntry = {
      errorId,
      message: error.message,
      stack: error.stack,
      timestamp: new Date().toISOString(),
      userAgent: typeof window !== 'undefined' ? window.navigator.userAgent : 'unknown',
      url: typeof window !== 'undefined' ? window.location.href : 'unknown',
      ...errorInfo,
    }

    console.error('🚨 Hook Error Handler:', logEntry)

    // In a real app, you might want to show a toast notification
    // or redirect to an error page
  }
}

/**
 * Simple error display component for inline errors
 */
interface ErrorDisplayProps {
  error?: string | null
  errorId?: string
  className?: string
}

export function ErrorDisplay({ error, errorId, className = '' }: ErrorDisplayProps) {
  if (!error) return null

  return (
    <div className={`rounded-md bg-red-50 p-4 ${className}`}>
      <div className="flex">
        <div className="flex-shrink-0">
          <svg
            className="h-5 w-5 text-red-400"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
              clipRule="evenodd"
            />
          </svg>
        </div>
        <div className="ml-3">
          <h3 className="text-sm font-medium text-red-800">Error</h3>
          <div className="mt-2 text-sm text-red-700">
            <p>{error}</p>
            {errorId && (
              <p className="mt-1 text-xs text-red-600">Error ID: {errorId}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * Network error component for API errors
 */
interface NetworkErrorProps {
  error: {
    message: string
    errorId?: string
    statusCode?: number
  }
  onRetry?: () => void
  className?: string
}

export function NetworkError({ error, onRetry, className = '' }: NetworkErrorProps) {
  return (
    <div className={`rounded-lg bg-red-50 border border-red-200 p-4 ${className}`}>
      <div className="flex">
        <div className="flex-shrink-0">
          <svg
            className="h-5 w-5 text-red-500"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
              clipRule="evenodd"
            />
          </svg>
        </div>
        <div className="ml-3 flex-1">
          <h3 className="text-sm font-semibold text-red-800">
            Error
          </h3>
          <div className="mt-2 text-sm text-red-700">
            <p className="font-medium">{error.message}</p>
            {error.errorId && (
              <p className="mt-1 text-xs text-red-600 font-mono bg-red-100 px-2 py-1 rounded">
                Error ID: {error.errorId}
              </p>
            )}
          </div>
          {onRetry && (
            <div className="mt-3">
              <Button
                onClick={onRetry}
                variant="secondary"
                size="sm"
                className="bg-red-100 text-red-800 hover:bg-red-200 border-red-300 font-medium"
              >
                Try Again
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
