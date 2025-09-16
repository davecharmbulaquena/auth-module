'use client'

import { useState } from 'react'
import { signOut } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { useAuthActions } from '@/lib/stores/auth-store'

interface LogoutButtonProps {
  onSuccess?: () => void
  onError?: (error: string) => void
  redirectTo?: string
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link'
  size?: 'default' | 'sm' | 'lg' | 'icon'
  className?: string
  children?: React.ReactNode
  showIcon?: boolean
}

export function LogoutButton({
  onSuccess,
  onError,
  redirectTo = '/login',
  variant = 'outline',
  size = 'default',
  className,
  children,
  showIcon = true,
}: LogoutButtonProps) {
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()
  const { logout: clearAuthStore } = useAuthActions()

  const handleLogout = async () => {
    try {
      setIsLoading(true)

      // Clear the Zustand auth store first
      clearAuthStore()

      // Sign out with NextAuth
      const result = await signOut({
        redirect: false,
        callbackUrl: redirectTo,
      })

      // Handle successful logout
      onSuccess?.()
      
      // Redirect to login page or specified URL
      router.push(redirectTo)
    } catch (error) {
      const errorMessage = 'Failed to sign out. Please try again.'
      onError?.(errorMessage)
      console.error('Logout error:', error)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={handleLogout}
      disabled={isLoading}
      loading={isLoading}
      className={className}
    >
      {!isLoading && showIcon && (
        <svg
          className="mr-2 h-4 w-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
          />
        </svg>
      )}
      {children || (isLoading ? 'Signing out...' : 'Sign out')}
    </Button>
  )
}

// Compact logout button for smaller spaces
export function LogoutButtonCompact({
  onSuccess,
  onError,
  redirectTo = '/login',
  className,
}: Omit<LogoutButtonProps, 'children' | 'variant' | 'size' | 'showIcon'>) {
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()
  const { logout: clearAuthStore } = useAuthActions()

  const handleLogout = async () => {
    try {
      setIsLoading(true)
      clearAuthStore()
      
      await signOut({
        redirect: false,
        callbackUrl: redirectTo,
      })

      onSuccess?.()
      router.push(redirectTo)
    } catch (error) {
      const errorMessage = 'Failed to sign out. Please try again.'
      onError?.(errorMessage)
      console.error('Logout error:', error)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={handleLogout}
      disabled={isLoading}
      loading={isLoading}
      className={className}
      aria-label="Sign out"
    >
      {!isLoading && (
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
            d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
          />
        </svg>
      )}
    </Button>
  )
}

// Logout button with confirmation dialog
export function LogoutButtonWithConfirmation({
  onSuccess,
  onError,
  redirectTo = '/login',
  variant = 'outline',
  size = 'default',
  className,
  children,
  showIcon = true,
}: LogoutButtonProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const router = useRouter()
  const { logout: clearAuthStore } = useAuthActions()

  const handleLogout = async () => {
    try {
      setIsLoading(true)
      setShowConfirmation(false)
      
      clearAuthStore()
      
      await signOut({
        redirect: false,
        callbackUrl: redirectTo,
      })

      onSuccess?.()
      router.push(redirectTo)
    } catch (error) {
      const errorMessage = 'Failed to sign out. Please try again.'
      onError?.(errorMessage)
      console.error('Logout error:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleConfirmLogout = () => {
    setShowConfirmation(true)
  }

  const handleCancelLogout = () => {
    setShowConfirmation(false)
  }

  if (showConfirmation) {
    return (
      <div className="flex items-center space-x-2">
        <span className="text-sm text-muted-foreground">Sign out?</span>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={handleLogout}
          disabled={isLoading}
          loading={isLoading}
        >
          Yes
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleCancelLogout}
          disabled={isLoading}
        >
          No
        </Button>
      </div>
    )
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={handleConfirmLogout}
      disabled={isLoading}
      className={className}
    >
      {showIcon && (
        <svg
          className="mr-2 h-4 w-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
          />
        </svg>
      )}
      {children || 'Sign out'}
    </Button>
  )
}

export default LogoutButton
