'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { signIn } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { Input, PasswordInput } from '@/components/ui/Input'
import { loginSchema, type LoginFormData } from '@/lib/utils/validation'
import { useAuthActions } from '@/lib/stores/auth-store'
import { ErrorDisplay, NetworkError } from '@/components/ui/ErrorBoundary'
import { useToast, AuthErrorToast } from '@/components/ui/Toast'
import { FormErrorBoundary } from './FormErrorBoundary'
import { useAuthErrorReporting } from './AuthErrorProvider'
import {
  inputSanitizer,
  validateEmail,
  validatePassword,
  sanitizeEmail,
  sanitizePassword
} from '@/lib/utils/input-sanitizer'

interface LoginFormProps {
  onSuccess?: () => void
  onError?: (error: string) => void
  redirectTo?: string
}

export function LoginForm({ onSuccess, onError, redirectTo = '/dashboard' }: LoginFormProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [generalError, setGeneralError] = useState<{ message: string; errorId?: string; statusCode?: number } | null>(null)
  const router = useRouter()
  const { setError: setAuthError } = useAuthActions()
  const { reportFormError, reportNetworkError, reportAuthError } = useAuthErrorReporting()

  const {
    register,
    handleSubmit,
    formState: { errors, isValid },
    setError,
    clearErrors,
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    mode: 'onChange',
  })

  const onSubmit = async (data: LoginFormData) => {
    try {
      setIsLoading(true)
      setGeneralError(null)
      clearErrors()

      // Sanitize and validate inputs
      const emailValidation = validateEmail(data.email)
      const passwordValidation = validatePassword(data.password)

      // Check for validation errors
      if (!emailValidation.isValid) {
        setError('email', { message: emailValidation.errors[0] })
        setIsLoading(false)
        return
      }

      if (!passwordValidation.isValid) {
        setError('password', { message: passwordValidation.errors[0] })
        setIsLoading(false)
        return
      }

      // Use sanitized values
      const sanitizedEmail = emailValidation.sanitizedValue
      const sanitizedPassword = passwordValidation.sanitizedValue

      // First check rate limiting and verify credentials
      const rateLimitResponse = await fetch('/api/auth/signin-with-rate-limit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: sanitizedEmail,
          password: sanitizedPassword,
          provider: 'credentials',
        }),
      })

      const rateLimitResult = await rateLimitResponse.json()

      if (!rateLimitResponse.ok) {
        if (rateLimitResponse.status === 429) {
          // Rate limited
          const retryAfter = rateLimitResult.retryAfter || 60
          const errorMessage = `Too many login attempts. Please try again in ${retryAfter} seconds.`
          setGeneralError({
            message: errorMessage,
            statusCode: 429,
          })
          setAuthError(errorMessage)
          onError?.(errorMessage)

          // Report rate limit error
          reportFormError(errorMessage, 'login', {
            statusCode: 429,
            retryAfter,
            endpoint: '/api/auth/signin-with-rate-limit',
          })
          return
        } else if (rateLimitResponse.status === 401) {
          // Invalid credentials
          setError('email', { message: ' ' }) // Empty space to show error styling
          setError('password', { message: 'Invalid email or password' })
          const errorMessage = 'Invalid email or password'
          setAuthError(errorMessage)
          onError?.(errorMessage)

          // Report authentication error
          reportAuthError(errorMessage, undefined, {
            statusCode: 401,
            email: data.email,
            endpoint: '/api/auth/signin-with-rate-limit',
          })
          return
        } else {
          // Other errors
          const errorMessage = rateLimitResult.error || 'Login failed. Please try again.'
          setGeneralError({
            message: errorMessage,
            statusCode: rateLimitResponse.status,
            errorId: rateLimitResult.errorId,
          })
          setAuthError(errorMessage)
          onError?.(errorMessage)

          // Report general error
          reportFormError(errorMessage, 'login', {
            statusCode: rateLimitResponse.status,
            errorId: rateLimitResult.errorId,
            endpoint: '/api/auth/signin-with-rate-limit',
          })
          return
        }
      }

      // Rate limit passed and credentials verified, now sign in with NextAuth
      const result = await signIn('credentials', {
        email: data.email,
        password: data.password,
        redirect: false,
      })

      if (result?.error) {
        // Handle authentication errors
        const errorMessage = getErrorMessage(result.error)

        if (result.error.includes('Invalid email or password')) {
          // Set field-specific errors for invalid credentials
          setError('email', { message: ' ' }) // Empty space to show error styling
          setError('password', { message: 'Invalid email or password' })

          // Report authentication error
          reportAuthError(errorMessage, undefined, {
            provider: 'credentials',
            email: data.email,
            nextAuthError: result.error,
          })
        } else {
          setGeneralError({
            message: errorMessage,
            statusCode: 500,
          })

          // Report general authentication error
          reportAuthError(errorMessage, undefined, {
            provider: 'credentials',
            nextAuthError: result.error,
            statusCode: 500,
          })
        }

        setAuthError(errorMessage)
        onError?.(errorMessage)
        return
      }

      if (result?.ok) {
        // Success - redirect to dashboard or specified page
        onSuccess?.()
        router.push(redirectTo)
      }
    } catch (error) {
      const errorMessage = 'An unexpected error occurred. Please try again.'
      setGeneralError({
        message: errorMessage,
        statusCode: 500,
      })
      setAuthError(errorMessage)
      onError?.(errorMessage)

      // Report network error
      reportNetworkError(
        error instanceof Error ? error : new Error(errorMessage),
        '/api/auth/signin-with-rate-limit',
        {
          formType: 'login',
          email: data?.email,
          userAgent: typeof window !== 'undefined' ? window.navigator.userAgent : 'unknown',
        }
      )
    } finally {
      setIsLoading(false)
    }
  }

  const getErrorMessage = (error: string): string => {
    // Map NextAuth errors to user-friendly messages
    const errorMap: Record<string, string> = {
      'CredentialsSignin': 'Invalid email or password',
      'Invalid email or password': 'Invalid email or password',
      'Too many attempts': 'Too many login attempts. Please try again later.',
      'Account locked': 'Account temporarily locked. Please try again later.',
      'Network error': 'Network error. Please check your connection and try again.',
    }

    return errorMap[error] || 'An unexpected error occurred. Please try again.'
  }

  return (
    <FormErrorBoundary
      formType="login"
      onError={(error, errorInfo) => {
        reportFormError(error, 'login', {
          componentStack: errorInfo.componentStack,
        })
      }}
      onRetry={() => {
        setGeneralError(null)
        clearErrors()
      }}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {/* General error message */}
      {generalError && (
        <NetworkError
          error={generalError}
          onRetry={() => setGeneralError(null)}
        />
      )}

      {/* Email field */}
      <Input
        {...register('email')}
        type="email"
        label="Email"
        placeholder="your@email.com"
        error={errors.email?.message}
        disabled={isLoading}
        autoComplete="email"
        required
        startIcon={
          <svg
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.207"
            />
          </svg>
        }
      />

      {/* Password field */}
      <PasswordInput
        {...register('password')}
        label="Password"
        placeholder="Your password"
        error={errors.password?.message}
        disabled={isLoading}
        autoComplete="current-password"
        required
      />

      {/* Submit button */}
      <Button
        type="submit"
        className="w-full"
        loading={isLoading}
        disabled={!isValid || isLoading}
      >
        {isLoading ? 'Signing in...' : 'Sign in'}
      </Button>
    </form>
    </FormErrorBoundary>
  )
}

export default LoginForm
