/**
 * Unit tests for AuthErrorBoundary component
 */

import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { AuthErrorBoundary } from './AuthErrorBoundary'
import { ErrorCategory } from '@/lib/utils/error-handler'

// Mock next-auth/react
jest.mock('next-auth/react', () => ({
  signOut: jest.fn(),
}))

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
  }),
}))

// Component that throws an error for testing
function ThrowError({ shouldThrow, errorType }: { shouldThrow: boolean; errorType?: string }) {
  if (shouldThrow) {
    const error = new Error(errorType || 'Test error')
    throw error
  }
  return <div>No error</div>
}

describe('AuthErrorBoundary', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    // Mock console.error to avoid noise in tests
    jest.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('should render children when there is no error', () => {
    render(
      <AuthErrorBoundary>
        <ThrowError shouldThrow={false} />
      </AuthErrorBoundary>
    )

    expect(screen.getByText('No error')).toBeInTheDocument()
  })

  it('should catch and display authentication errors', () => {
    render(
      <AuthErrorBoundary>
        <ThrowError shouldThrow={true} errorType="session expired" />
      </AuthErrorBoundary>
    )

    expect(screen.getByText('Authentication Error')).toBeInTheDocument()
    expect(screen.getByText(/Your session has expired or is invalid/)).toBeInTheDocument()
    expect(screen.getByText('Sign Out & Retry')).toBeInTheDocument()
  })

  it('should catch and display authorization errors', () => {
    render(
      <AuthErrorBoundary>
        <ThrowError shouldThrow={true} errorType="permission denied" />
      </AuthErrorBoundary>
    )

    expect(screen.getByText('Authentication Error')).toBeInTheDocument()
    expect(screen.getByText(/You do not have permission/)).toBeInTheDocument()
    expect(screen.getByText('Go to Dashboard')).toBeInTheDocument()
  })

  it('should catch and display network errors', () => {
    render(
      <AuthErrorBoundary>
        <ThrowError shouldThrow={true} errorType="network connection failed" />
      </AuthErrorBoundary>
    )

    expect(screen.getByText('Authentication Error')).toBeInTheDocument()
    expect(screen.getByText(/Network connection error/)).toBeInTheDocument()
    expect(screen.getByText('Retry')).toBeInTheDocument()
  })

  it('should catch and display rate limit errors', () => {
    render(
      <AuthErrorBoundary>
        <ThrowError shouldThrow={true} errorType="rate limit exceeded" />
      </AuthErrorBoundary>
    )

    expect(screen.getByText('Authentication Error')).toBeInTheDocument()
    expect(screen.getByText(/Too many requests/)).toBeInTheDocument()
    expect(screen.getByText('Wait & Retry')).toBeInTheDocument()
  })

  it('should handle retry functionality', async () => {
    const { rerender } = render(
      <AuthErrorBoundary>
        <ThrowError shouldThrow={true} errorType="network error" />
      </AuthErrorBoundary>
    )

    expect(screen.getByText('Authentication Error')).toBeInTheDocument()

    // Click retry button
    fireEvent.click(screen.getByText('Retry'))

    // Should show recovering state
    expect(screen.getByText('Recovering...')).toBeInTheDocument()

    // Wait for recovery to complete
    await waitFor(() => {
      expect(screen.queryByText('Recovering...')).not.toBeInTheDocument()
    }, { timeout: 2000 })

    // Rerender with no error to simulate successful recovery
    rerender(
      <AuthErrorBoundary>
        <ThrowError shouldThrow={false} />
      </AuthErrorBoundary>
    )

    expect(screen.getByText('No error')).toBeInTheDocument()
  })

  it('should call custom error handler when provided', () => {
    const onError = jest.fn()

    render(
      <AuthErrorBoundary onError={onError}>
        <ThrowError shouldThrow={true} errorType="test error" />
      </AuthErrorBoundary>
    )

    expect(onError).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({
        componentStack: expect.any(String),
      })
    )
  })

  it('should display custom fallback when provided', () => {
    const customFallback = <div>Custom error fallback</div>

    render(
      <AuthErrorBoundary fallback={customFallback}>
        <ThrowError shouldThrow={true} />
      </AuthErrorBoundary>
    )

    expect(screen.getByText('Custom error fallback')).toBeInTheDocument()
    expect(screen.queryByText('Authentication Error')).not.toBeInTheDocument()
  })

  it('should show error ID in development mode', () => {
    const originalEnv = process.env.NODE_ENV
    process.env.NODE_ENV = 'development'

    render(
      <AuthErrorBoundary>
        <ThrowError shouldThrow={true} />
      </AuthErrorBoundary>
    )

    expect(screen.getByText(/Error ID:/)).toBeInTheDocument()
    expect(screen.getByText('Development Error Details')).toBeInTheDocument()

    process.env.NODE_ENV = originalEnv
  })

  it('should not show error details in production mode', () => {
    const originalEnv = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'

    render(
      <AuthErrorBoundary>
        <ThrowError shouldThrow={true} />
      </AuthErrorBoundary>
    )

    expect(screen.queryByText('Development Error Details')).not.toBeInTheDocument()

    process.env.NODE_ENV = originalEnv
  })

  it('should limit retry attempts', () => {
    const { rerender } = render(
      <AuthErrorBoundary>
        <ThrowError shouldThrow={true} errorType="network error" />
      </AuthErrorBoundary>
    )

    // First retry
    fireEvent.click(screen.getByText('Retry'))
    
    // Simulate failed retry by re-rendering with error
    rerender(
      <AuthErrorBoundary>
        <ThrowError shouldThrow={true} errorType="network error" />
      </AuthErrorBoundary>
    )

    // Should show retry count
    expect(screen.getByText(/Retry attempt: 1\/3/)).toBeInTheDocument()

    // Continue retrying until max attempts
    for (let i = 2; i <= 3; i++) {
      if (screen.queryByText('Retry')) {
        fireEvent.click(screen.getByText('Retry'))
        rerender(
          <AuthErrorBoundary>
            <ThrowError shouldThrow={true} errorType="network error" />
          </AuthErrorBoundary>
        )
        expect(screen.getByText(new RegExp(`Retry attempt: ${i}/3`))).toBeInTheDocument()
      }
    }

    // After max retries, retry button should not be available for network errors
    // (but refresh should still be available)
    expect(screen.queryByText('Retry')).not.toBeInTheDocument()
    expect(screen.getByText('Refresh Page')).toBeInTheDocument()
  })

  it('should categorize errors correctly', () => {
    // Test authentication error categorization
    expect(AuthErrorBoundary.categorizeAuthError(new Error('session expired'))).toBe(ErrorCategory.AUTHENTICATION)
    expect(AuthErrorBoundary.categorizeAuthError(new Error('invalid token'))).toBe(ErrorCategory.AUTHENTICATION)
    
    // Test authorization error categorization
    expect(AuthErrorBoundary.categorizeAuthError(new Error('permission denied'))).toBe(ErrorCategory.AUTHORIZATION)
    expect(AuthErrorBoundary.categorizeAuthError(new Error('unauthorized access'))).toBe(ErrorCategory.AUTHORIZATION)
    
    // Test network error categorization
    expect(AuthErrorBoundary.categorizeAuthError(new Error('network timeout'))).toBe(ErrorCategory.NETWORK_ERROR)
    expect(AuthErrorBoundary.categorizeAuthError(new Error('fetch failed'))).toBe(ErrorCategory.NETWORK_ERROR)
    
    // Test rate limit error categorization
    expect(AuthErrorBoundary.categorizeAuthError(new Error('rate limit exceeded'))).toBe(ErrorCategory.RATE_LIMIT)
    expect(AuthErrorBoundary.categorizeAuthError(new Error('too many requests'))).toBe(ErrorCategory.RATE_LIMIT)
    
    // Test default categorization
    expect(AuthErrorBoundary.categorizeAuthError(new Error('unknown error'))).toBe(ErrorCategory.SERVER_ERROR)
  })

  it('should handle sign out functionality', async () => {
    const { signOut } = require('next-auth/react')
    
    render(
      <AuthErrorBoundary showSignOutOption={true}>
        <ThrowError shouldThrow={true} errorType="session error" />
      </AuthErrorBoundary>
    )

    fireEvent.click(screen.getByText('Sign Out & Retry'))

    expect(signOut).toHaveBeenCalledWith({
      callbackUrl: expect.any(String),
      redirect: true,
    })
  })

  it('should handle delayed retry for rate limit errors', async () => {
    jest.useFakeTimers()

    render(
      <AuthErrorBoundary>
        <ThrowError shouldThrow={true} errorType="rate limit exceeded" />
      </AuthErrorBoundary>
    )

    fireEvent.click(screen.getByText('Wait & Retry'))

    // Should show recovering state
    expect(screen.getByText('Recovering...')).toBeInTheDocument()

    // Fast-forward time
    jest.advanceTimersByTime(5000)

    await waitFor(() => {
      expect(screen.queryByText('Recovering...')).not.toBeInTheDocument()
    })

    jest.useRealTimers()
  })
})
