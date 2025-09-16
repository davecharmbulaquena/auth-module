/**
 * Rate limiting utility for authentication attempts
 * Implements sliding window rate limiting to prevent brute force attacks
 */

export interface RateLimitConfig {
  /** Maximum number of attempts allowed */
  maxAttempts: number
  /** Time window in milliseconds */
  windowMs: number
  /** Optional custom identifier (defaults to IP address) */
  identifier?: string
}

export interface RateLimitResult {
  /** Whether the request is allowed */
  allowed: boolean
  /** Number of attempts remaining */
  remaining: number
  /** Time until reset in milliseconds */
  resetTime: number
  /** Total number of attempts in current window */
  totalAttempts: number
}

export interface AttemptRecord {
  /** Timestamp of the attempt */
  timestamp: number
  /** IP address or identifier */
  identifier: string
}

// In-memory storage for rate limiting (in production, use Redis or similar)
const attemptStore = new Map<string, AttemptRecord[]>()

/**
 * Default rate limit configurations
 */
export const RATE_LIMIT_CONFIGS = {
  LOGIN: {
    maxAttempts: 10,
    windowMs: 60 * 1000, // 1 minute
  },
  REGISTRATION: {
    maxAttempts: 5,
    windowMs: 60 * 1000, // 1 minute
  },
  PASSWORD_RESET: {
    maxAttempts: 3,
    windowMs: 60 * 1000, // 1 minute
  },
} as const

/**
 * Rate limiting utility class
 */
export class RateLimiter {
  private config: RateLimitConfig

  constructor(config: RateLimitConfig) {
    this.config = config
  }

  /**
   * Check if a request should be rate limited
   * @param identifier - Unique identifier (IP address, user ID, etc.)
   * @returns Rate limit result
   */
  checkLimit(identifier: string): RateLimitResult {
    const now = Date.now()
    const windowStart = now - this.config.windowMs
    
    // Get existing attempts for this identifier
    const attempts = attemptStore.get(identifier) || []
    
    // Filter out attempts outside the current window
    const validAttempts = attempts.filter(attempt => attempt.timestamp > windowStart)
    
    // Update the store with valid attempts
    attemptStore.set(identifier, validAttempts)
    
    const totalAttempts = validAttempts.length
    const remaining = Math.max(0, this.config.maxAttempts - totalAttempts)
    const allowed = totalAttempts < this.config.maxAttempts
    
    // Calculate reset time (when the oldest attempt will expire)
    const oldestAttempt = validAttempts[0]
    const resetTime = oldestAttempt 
      ? oldestAttempt.timestamp + this.config.windowMs - now
      : 0

    return {
      allowed,
      remaining,
      resetTime: Math.max(0, resetTime),
      totalAttempts,
    }
  }

  /**
   * Record a new attempt
   * @param identifier - Unique identifier
   */
  recordAttempt(identifier: string): void {
    const now = Date.now()
    const attempts = attemptStore.get(identifier) || []
    
    // Add new attempt
    attempts.push({
      timestamp: now,
      identifier,
    })
    
    // Clean up old attempts
    const windowStart = now - this.config.windowMs
    const validAttempts = attempts.filter(attempt => attempt.timestamp > windowStart)
    
    attemptStore.set(identifier, validAttempts)
  }

  /**
   * Reset attempts for a specific identifier
   * @param identifier - Unique identifier to reset
   */
  resetAttempts(identifier: string): void {
    attemptStore.delete(identifier)
  }

  /**
   * Get current attempt count for an identifier
   * @param identifier - Unique identifier
   * @returns Current number of attempts in the window
   */
  getAttemptCount(identifier: string): number {
    const now = Date.now()
    const windowStart = now - this.config.windowMs
    const attempts = attemptStore.get(identifier) || []
    
    return attempts.filter(attempt => attempt.timestamp > windowStart).length
  }
}

/**
 * Utility functions for common rate limiting scenarios
 */

/**
 * Create a rate limiter for login attempts
 */
export function createLoginRateLimiter(): RateLimiter {
  return new RateLimiter(RATE_LIMIT_CONFIGS.LOGIN)
}

/**
 * Create a rate limiter for registration attempts
 */
export function createRegistrationRateLimiter(): RateLimiter {
  return new RateLimiter(RATE_LIMIT_CONFIGS.REGISTRATION)
}

/**
 * Create a rate limiter for password reset attempts
 */
export function createPasswordResetRateLimiter(): RateLimiter {
  return new RateLimiter(RATE_LIMIT_CONFIGS.PASSWORD_RESET)
}

/**
 * Extract IP address from Next.js request
 * @param request - Next.js request object
 * @returns IP address string
 */
export function getClientIP(request: Request): string {
  // Try to get IP from various headers (for proxies, load balancers, etc.)
  const forwardedFor = request.headers.get('x-forwarded-for')
  const realIP = request.headers.get('x-real-ip')
  const cfConnectingIP = request.headers.get('cf-connecting-ip')
  
  if (forwardedFor) {
    // x-forwarded-for can contain multiple IPs, take the first one
    return forwardedFor.split(',')[0].trim()
  }
  
  if (realIP) {
    return realIP
  }
  
  if (cfConnectingIP) {
    return cfConnectingIP
  }
  
  // Fallback to a default IP if none found
  return '127.0.0.1'
}

/**
 * Clean up expired attempts from memory
 * Should be called periodically to prevent memory leaks
 */
export function cleanupExpiredAttempts(): void {
  const now = Date.now()
  
  for (const [identifier, attempts] of attemptStore.entries()) {
    // Remove attempts older than the maximum window (using login window as reference)
    const maxWindow = Math.max(
      RATE_LIMIT_CONFIGS.LOGIN.windowMs,
      RATE_LIMIT_CONFIGS.REGISTRATION.windowMs,
      RATE_LIMIT_CONFIGS.PASSWORD_RESET.windowMs
    )
    
    const validAttempts = attempts.filter(
      attempt => attempt.timestamp > now - maxWindow
    )
    
    if (validAttempts.length === 0) {
      attemptStore.delete(identifier)
    } else {
      attemptStore.set(identifier, validAttempts)
    }
  }
}

// Set up periodic cleanup (every 5 minutes)
if (typeof window === 'undefined') {
  // Only run on server side
  setInterval(cleanupExpiredAttempts, 5 * 60 * 1000)
}
