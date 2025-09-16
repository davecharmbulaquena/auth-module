/**
 * Rate limiting middleware for authentication routes
 */

import { NextRequest, NextResponse } from 'next/server'
import { createLoginRateLimiter, getClientIP } from '@/lib/utils/rate-limit'

/**
 * Rate limiting middleware for login attempts
 * @param request - Next.js request object
 * @returns Response or null if request should continue
 */
export async function authRateLimitMiddleware(request: NextRequest): Promise<NextResponse | null> {
  // Only apply rate limiting to signin requests
  if (!request.url.includes('/api/auth/signin') || request.method !== 'POST') {
    return null // Continue with normal processing
  }

  const rateLimiter = createLoginRateLimiter()
  const clientIP = getClientIP(request)
  const rateLimit = rateLimiter.checkLimit(clientIP)

  if (!rateLimit.allowed) {
    rateLimiter.recordAttempt(clientIP) // Record the blocked attempt
    
    return NextResponse.json(
      {
        error: 'Too many login attempts. Please try again later.',
        retryAfter: Math.ceil(rateLimit.resetTime / 1000) // seconds
      },
      {
        status: 429,
        headers: {
          'Retry-After': Math.ceil(rateLimit.resetTime / 1000).toString(),
          'X-RateLimit-Limit': '10',
          'X-RateLimit-Remaining': rateLimit.remaining.toString(),
          'X-RateLimit-Reset': new Date(Date.now() + rateLimit.resetTime).toISOString(),
        }
      }
    )
  }

  // Request is allowed, continue processing
  return null
}

/**
 * Record a failed login attempt
 * @param request - Next.js request object
 */
export function recordFailedLoginAttempt(request: NextRequest): void {
  const rateLimiter = createLoginRateLimiter()
  const clientIP = getClientIP(request)
  rateLimiter.recordAttempt(clientIP)
}

/**
 * Check if login attempts are rate limited for an IP
 * @param request - Next.js request object
 * @returns Rate limit status
 */
export function checkLoginRateLimit(request: NextRequest) {
  const rateLimiter = createLoginRateLimiter()
  const clientIP = getClientIP(request)
  return rateLimiter.checkLimit(clientIP)
}
