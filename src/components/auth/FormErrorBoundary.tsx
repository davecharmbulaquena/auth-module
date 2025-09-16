'use client'

import React, { Component, ErrorInfo, ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { SecureErrorHandler, ErrorCategory } from '@/lib/utils/error-handler'

interface Props {
  children: ReactNode
  formType: 'login' | 'register' | 'forgot-password' | 'reset-password' | 'profile'
  onError?: (error: Error, errorInfo: ErrorInfo) => void
  onRetry?: () => void
  fallback?: ReactNode
}

interface State {
  hasError: boolean
  error?: Error
  errorId?: string
  errorType: 'validation' | 'network' | 'authentication' | 'unknown'
  retryCount: number
  isRetrying: boolean
  formData?: Record<string, any>
}

/**
 * Form-specific error boundary for authentication forms
 * Handles form validation errors, network errors, and provides recovery options
 */
export class FormErrorBoundary extends Component<Props, State> {
  private maxRetries = 2

  constructor(props: Props) {
    super(props)
    this.state = {
      hasError: false,
      errorType: 'unknown',
      retryCount: 0,
      isRetrying: false,
    }
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    const errorType = FormErrorBoundary.categorizeFormError(error)
    const errorId = `form_${Date.now()}_${Math.random().toString(36).substring(2)}`
    
    return {
      hasError: true,
      error,
      errorId,
      errorType,
    }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Determine error category for logging
    let category: ErrorCategory
    switch (this.state.errorType) {
      case 'validation':
        category = ErrorCategory.VALIDATION
        break
      case 'network':
        category = ErrorCategory.NETWORK_ERROR
        break
      case 'authentication':
        category = ErrorCategory.AUTHENTICATION
        break
      default:
        category = ErrorCategory.SERVER_ERROR
    }

    // Create secure error for logging
    const secureError = SecureErrorHandler.createError(
      category,
      `Form error boundary (${this.props.formType}) caught: ${error.message}`,
      {
        formType: this.props.formType,
        errorType: this.state.errorType,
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
   * Categorize form errors for appropriate handling
   */
  static categorizeFormError(error: Error): 'validation' | 'network' | 'authentication' | 'unknown' {
    const message = error.message.toLowerCase()
    
    if (message.includes('validation') || message.includes('required') || message.includes('invalid')) {
      return 'validation'
    }
    
    if (message.includes('network') || message.includes('fetch') || message.includes('connection')) {
      return 'network'
    }
    
    if (message.includes('auth') || message.includes('login') || message.includes('credential')) {
      return 'authentication'
    }
    
    return 'unknown'
  }

  /**
   * Get form-specific error messages and recovery options
   */
  getFormErrorInfo(): {
    title: string
    message: string
    canRetry: boolean
    showFormReset: boolean
    actions: Array<{ label: string; action: () => void; variant?: 'default' | 'secondary' | 'destructive' }>
  } {
    const { errorType, retryCount } = this.state
    const canRetry = retryCount < this.maxRetries

    switch (errorType) {
      case 'validation':
        return {
          title: 'Form Validation Error',
          message: 'There was a problem with the form data. Please check your input and try again.',
          canRetry: true,
          showFormReset: true,
          actions: [
            {
              label: 'Reset Form',
              action: this.handleFormReset,
              variant: 'default',
            },
            {
              label: 'Refresh Page',
              action: this.handleRefresh,
              variant: 'secondary',
            },
          ],
        }

      case 'network':
        return {
          title: 'Connection Error',
          message: 'Unable to connect to the server. Please check your internet connection and try again.',
          canRetry: canRetry,
          showFormReset: false,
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

      case 'authentication':
        return {
          title: `${this.getFormDisplayName()} Error`,
          message: this.getAuthErrorMessage(),
          canRetry: canRetry,
          showFormReset: true,
          actions: [
            ...(canRetry ? [{
              label: 'Try Again',
              action: this.handleRetry,
              variant: 'default' as const,
            }] : []),
            {
              label: 'Reset Form',
              action: this.handleFormReset,
              variant: 'secondary',
            },
            ...(this.props.formType === 'login' ? [{
              label: 'Forgot Password?',
              action: () => window.location.href = '/forgot-password',
              variant: 'secondary' as const,
            }] : []),
          ],
        }

      default:
        return {
          title: 'Unexpected Error',
          message: `An unexpected error occurred while processing your ${this.getFormDisplayName().toLowerCase()}. Please try again.`,
          canRetry: canRetry,
          showFormReset: true,
          actions: [
            ...(canRetry ? [{
              label: 'Retry',
              action: this.handleRetry,
              variant: 'default' as const,
            }] : []),
            {
              label: 'Reset Form',
              action: this.handleFormReset,
              variant: 'secondary',
            },
            {
              label: 'Refresh Page',
              action: this.handleRefresh,
              variant: 'secondary',
            },
          ],
        }
    }
  }

  getFormDisplayName(): string {
    switch (this.props.formType) {
      case 'login':
        return 'Sign In'
      case 'register':
        return 'Registration'
      case 'forgot-password':
        return 'Password Reset Request'
      case 'reset-password':
        return 'Password Reset'
      case 'profile':
        return 'Profile Update'
      default:
        return 'Form'
    }
  }

  getAuthErrorMessage(): string {
    switch (this.props.formType) {
      case 'login':
        return 'Unable to sign in. Please check your credentials and try again.'
      case 'register':
        return 'Unable to create your account. Please check your information and try again.'
      case 'forgot-password':
        return 'Unable to send password reset email. Please try again.'
      case 'reset-password':
        return 'Unable to reset your password. Please try again.'
      case 'profile':
        return 'Unable to update your profile. Please try again.'
      default:
        return 'Authentication error occurred. Please try again.'
    }
  }

  handleRetry = () => {
    this.setState({ isRetrying: true })

    // Call custom retry handler if provided
    if (this.props.onRetry) {
      this.props.onRetry()
    }

    // Reset error state after a short delay
    setTimeout(() => {
      this.setState(prevState => ({
        hasError: false,
        error: undefined,
        errorId: undefined,
        retryCount: prevState.retryCount + 1,
        isRetrying: false,
      }))
    }, 1000)
  }

  handleFormReset = () => {
    // Clear form data and reset error state
    this.setState({
      hasError: false,
      error: undefined,
      errorId: undefined,
      retryCount: 0,
      formData: undefined,
    })

    // Trigger form reset by dispatching a custom event
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('form-reset', {
        detail: { formType: this.props.formType }
      }))
    }
  }

  handleRefresh = () => {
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

      const errorInfo = this.getFormErrorInfo()

      return (
        <div className="min-h-[200px] flex items-center justify-center bg-red-50 py-6 px-4 rounded-lg border border-red-200">
          <div className="max-w-sm w-full space-y-4">
            <div className="text-center">
              <div className="mx-auto h-8 w-8 text-red-500">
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
              <h3 className="mt-2 text-center text-lg font-medium text-gray-900">
                {errorInfo.title}
              </h3>
              <p className="mt-1 text-center text-sm text-gray-600">
                {errorInfo.message}
              </p>
              {this.state.errorId && (
                <p className="mt-1 text-center text-xs text-gray-500">
                  Error ID: {this.state.errorId}
                </p>
              )}
              {this.state.retryCount > 0 && (
                <p className="mt-1 text-center text-xs text-gray-500">
                  Attempt: {this.state.retryCount + 1}/{this.maxRetries + 1}
                </p>
              )}
            </div>

            {this.state.isRetrying ? (
              <div className="text-center">
                <div className="inline-flex items-center px-3 py-2 font-semibold leading-6 text-sm shadow rounded-md text-red-700 bg-red-100">
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-red-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Retrying...
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {errorInfo.actions.map((action, index) => (
                  <Button
                    key={index}
                    onClick={action.action}
                    className="w-full"
                    variant={action.variant || 'default'}
                    size="sm"
                  >
                    {action.label}
                  </Button>
                ))}
              </div>
            )}

            {process.env.NODE_ENV === 'development' && this.state.error && (
              <details className="mt-3 p-2 bg-red-100 border border-red-200 rounded-md">
                <summary className="text-xs font-medium text-red-800 cursor-pointer">
                  Development Error Details
                </summary>
                <pre className="mt-1 text-xs text-red-700 whitespace-pre-wrap overflow-auto max-h-20">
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
