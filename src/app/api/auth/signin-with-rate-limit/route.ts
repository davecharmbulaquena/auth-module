/**
 * Custom signin API route with rate limiting
 * This wraps NextAuth signin with rate limiting protection
 */

import { NextRequest, NextResponse } from 'next/server'
import { signIn } from 'next-auth/react'
import { createLoginRateLimiter, getClientIP } from '@/lib/utils/rate-limit'
import { UserService } from '@/lib/user-service'
import { SecureErrorHandler, ErrorUtils } from '@/lib/utils/error-handler'
import {
  securityLogger,
  SecurityEventType,
  SecurityEventSeverity,
  logAuthSuccess,
  logAuthFailure,
  logRateLimit
} from '@/lib/utils/security-logger'
import {
  auditTrail,
  AuditEventType,
  logUserLogin,
  logFailedLogin
} from '@/lib/utils/audit-trail'

export async function POST(request: NextRequest) {
  try {
    // Rate limiting check
    const rateLimiter = createLoginRateLimiter()
    const clientIP = getClientIP(request)
    const rateLimit = rateLimiter.checkLimit(clientIP)
    
    if (!rateLimit.allowed) {
      rateLimiter.recordAttempt(clientIP) // Record the blocked attempt

      // Log rate limit violation
      logRateLimit(
        {
          ip: clientIP,
          userAgent: request.headers.get('user-agent') || 'unknown',
          url: request.url,
          method: request.method,
        },
        10, // limit
        60000 // window in ms
      )

      const error = SecureErrorHandler.rateLimitError(
        `Login rate limit exceeded for IP: ${clientIP}`,
        {
          ip: clientIP,
          remaining: rateLimit.remaining,
          resetTime: rateLimit.resetTime,
          retryAfter: Math.ceil(rateLimit.resetTime / 1000),
        }
      )

      return ErrorUtils.createErrorResponse(error, {
        'Retry-After': Math.ceil(rateLimit.resetTime / 1000).toString(),
        'X-RateLimit-Limit': '10',
        'X-RateLimit-Remaining': rateLimit.remaining.toString(),
        'X-RateLimit-Reset': new Date(Date.now() + rateLimit.resetTime).toISOString(),
      })
    }

    const body = await request.json()
    const { email, password, provider = 'credentials' } = body

    // For credentials login, verify before recording attempt
    if (provider === 'credentials') {
      if (!email || !password) {
        rateLimiter.recordAttempt(clientIP)

        const error = SecureErrorHandler.validationError(
          `Login attempt with missing credentials from IP: ${clientIP}`,
          {
            ip: clientIP,
            missingFields: [!email && 'email', !password && 'password'].filter(Boolean),
          }
        )

        return ErrorUtils.createErrorResponse(error)
      }

      // Verify credentials
      const user = UserService.verifyCredentials(email, password)

      if (!user) {
        rateLimiter.recordAttempt(clientIP) // Record failed attempt

        // Log authentication failure
        const context = {
          ip: clientIP,
          userAgent: request.headers.get('user-agent') || 'unknown',
          url: request.url,
          method: request.method,
          email: email,
        }

        logAuthFailure(context, 'Invalid credentials')
        logFailedLogin(email, context)

        const error = SecureErrorHandler.authenticationError(
          `Failed login attempt for email: ${email} from IP: ${clientIP}`,
          {
            ip: clientIP,
            email: email,
            action: 'login_failed',
          }
        )

        return ErrorUtils.createErrorResponse(error)
      }

      // Successful verification - log success and return user info for client-side signin
      const context = {
        ip: clientIP,
        userAgent: request.headers.get('user-agent') || 'unknown',
        url: request.url,
        method: request.method,
        userId: user.id,
        email: user.email,
      }

      logAuthSuccess(context)
      logUserLogin(user.id, user.email, context)

      return NextResponse.json(
        {
          success: true,
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
          }
        },
        { status: 200 }
      )
    }

    // For other providers (Google), just check rate limit
    // The actual OAuth flow will be handled by NextAuth
    return NextResponse.json(
      { success: true, message: 'Rate limit check passed' },
      { status: 200 }
    )

  } catch (error) {
    // Record failed attempt for server errors too
    const rateLimiter = createLoginRateLimiter()
    const clientIP = getClientIP(request)
    rateLimiter.recordAttempt(clientIP)

    const secureError = SecureErrorHandler.handleUnknownError(error, {
      ip: clientIP,
      action: 'login',
      userAgent: request.headers.get('user-agent'),
    })

    return ErrorUtils.createErrorResponse(secureError)
  }
}
