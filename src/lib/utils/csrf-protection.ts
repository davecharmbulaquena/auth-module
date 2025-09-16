/**
 * Enhanced CSRF protection utilities
 * Provides additional CSRF protection beyond NextAuth's built-in protection
 */

import { NextRequest } from 'next/server'
import { headers } from 'next/headers'

/**
 * CSRF token configuration
 */
export const CSRF_CONFIG = {
  tokenLength: 32,
  cookieName: 'csrf-token',
  headerName: 'x-csrf-token',
  formFieldName: '_csrf',
  maxAge: 60 * 60 * 1000, // 1 hour in milliseconds
} as const

/**
 * Generate a cryptographically secure CSRF token
 */
export function generateCSRFToken(): string {
  // Use crypto.randomUUID() for better entropy
  const uuid1 = crypto.randomUUID().replace(/-/g, '')
  const uuid2 = crypto.randomUUID().replace(/-/g, '')
  
  // Combine and truncate to desired length
  const combined = uuid1 + uuid2
  return combined.substring(0, CSRF_CONFIG.tokenLength)
}

/**
 * Create CSRF token with timestamp for expiration
 */
export function createCSRFTokenWithTimestamp(): {
  token: string
  timestamp: number
  expires: number
} {
  const token = generateCSRFToken()
  const timestamp = Date.now()
  const expires = timestamp + CSRF_CONFIG.maxAge
  
  return { token, timestamp, expires }
}

/**
 * Validate CSRF token and check expiration
 */
export function validateCSRFToken(
  providedToken: string,
  storedToken: string,
  timestamp: number
): { valid: boolean; reason?: string } {
  // Check if token exists
  if (!providedToken || !storedToken) {
    return { valid: false, reason: 'Missing CSRF token' }
  }
  
  // Check if tokens match
  if (providedToken !== storedToken) {
    return { valid: false, reason: 'Invalid CSRF token' }
  }
  
  // Check if token has expired
  const now = Date.now()
  const expires = timestamp + CSRF_CONFIG.maxAge
  
  if (now > expires) {
    return { valid: false, reason: 'CSRF token expired' }
  }
  
  return { valid: true }
}

/**
 * Extract CSRF token from request
 */
export function extractCSRFToken(request: NextRequest): string | null {
  // Try header first
  const headerToken = request.headers.get(CSRF_CONFIG.headerName)
  if (headerToken) {
    return headerToken
  }
  
  // Try cookie
  const cookieToken = request.cookies.get(CSRF_CONFIG.cookieName)?.value
  if (cookieToken) {
    return cookieToken
  }
  
  return null
}

/**
 * Check if request needs CSRF protection
 */
export function requiresCSRFProtection(request: NextRequest): boolean {
  const method = request.method.toUpperCase()
  const pathname = request.nextUrl.pathname
  
  // Only protect state-changing methods
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    return false
  }
  
  // Skip CSRF for NextAuth routes (they have their own protection)
  if (pathname.startsWith('/api/auth/')) {
    return false
  }
  
  // Skip CSRF for webhook endpoints
  if (pathname.includes('/webhook')) {
    return false
  }
  
  // Skip CSRF for API routes that explicitly opt out
  const csrfSkip = request.headers.get('x-csrf-skip')
  if (csrfSkip === 'true') {
    return false
  }
  
  return true
}

/**
 * Validate origin header for CSRF protection
 */
export function validateOriginHeader(request: NextRequest): boolean {
  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  const referer = request.headers.get('referer')
  
  // For same-origin requests, origin should match host
  if (origin) {
    try {
      const originUrl = new URL(origin)
      const expectedOrigin = `${request.nextUrl.protocol}//${host}`
      
      if (origin !== expectedOrigin) {
        // Check if it's a trusted origin
        const trustedOrigins = process.env.TRUSTED_ORIGINS?.split(',') || []
        if (!trustedOrigins.includes(origin)) {
          return false
        }
      }
    } catch (error) {
      return false
    }
  }
  
  // For requests without origin, check referer
  if (!origin && referer) {
    try {
      const refererUrl = new URL(referer)
      const expectedHost = host || request.nextUrl.host
      
      if (refererUrl.host !== expectedHost) {
        return false
      }
    } catch (error) {
      return false
    }
  }
  
  return true
}

/**
 * Enhanced CSRF middleware for API routes
 */
export async function validateCSRFForAPI(request: NextRequest): Promise<{
  valid: boolean
  error?: string
  shouldSkip?: boolean
}> {
  // Check if CSRF protection is required
  if (!requiresCSRFProtection(request)) {
    return { valid: true, shouldSkip: true }
  }
  
  // Validate origin header first
  if (!validateOriginHeader(request)) {
    return { 
      valid: false, 
      error: 'Invalid origin header - possible CSRF attack' 
    }
  }
  
  // Extract CSRF token from request
  const providedToken = extractCSRFToken(request)
  
  if (!providedToken) {
    return { 
      valid: false, 
      error: 'CSRF token missing' 
    }
  }
  
  // For API routes, we need to validate against a stored token
  // This would typically be stored in a secure session or database
  // For now, we'll validate the token format and basic checks
  
  if (providedToken.length !== CSRF_CONFIG.tokenLength) {
    return { 
      valid: false, 
      error: 'Invalid CSRF token format' 
    }
  }
  
  // Additional validation would go here in a real implementation
  // For example, checking against a stored token in the session
  
  return { valid: true }
}

/**
 * CSRF protection for form submissions
 */
export class CSRFProtection {
  private static tokens = new Map<string, { token: string; timestamp: number }>()
  
  /**
   * Generate and store a CSRF token for a session
   */
  static generateTokenForSession(sessionId: string): string {
    const { token, timestamp } = createCSRFTokenWithTimestamp()
    
    // Store token with session ID
    this.tokens.set(sessionId, { token, timestamp })
    
    // Clean up expired tokens
    this.cleanupExpiredTokens()
    
    return token
  }
  
  /**
   * Validate CSRF token for a session
   */
  static validateTokenForSession(
    sessionId: string, 
    providedToken: string
  ): { valid: boolean; reason?: string } {
    const stored = this.tokens.get(sessionId)
    
    if (!stored) {
      return { valid: false, reason: 'No CSRF token found for session' }
    }
    
    const result = validateCSRFToken(providedToken, stored.token, stored.timestamp)
    
    // Remove token after validation (single use)
    if (result.valid) {
      this.tokens.delete(sessionId)
    }
    
    return result
  }
  
  /**
   * Clean up expired tokens
   */
  private static cleanupExpiredTokens(): void {
    const now = Date.now()
    
    for (const [sessionId, { timestamp }] of this.tokens.entries()) {
      if (now > timestamp + CSRF_CONFIG.maxAge) {
        this.tokens.delete(sessionId)
      }
    }
  }
  
  /**
   * Get token count (for monitoring)
   */
  static getTokenCount(): number {
    return this.tokens.size
  }
  
  /**
   * Clear all tokens (for testing)
   */
  static clearAllTokens(): void {
    this.tokens.clear()
  }
}

/**
 * Utility to get CSRF token for client-side use
 */
export async function getCSRFTokenForClient(): Promise<string | null> {
  try {
    // In a real implementation, this would get the token from the session
    // For now, we'll generate a new token
    return generateCSRFToken()
  } catch (error) {
    console.error('Failed to get CSRF token:', error)
    return null
  }
}

/**
 * Create CSRF cookie options
 */
export function createCSRFCookieOptions(isProduction: boolean = process.env.NODE_ENV === 'production') {
  return {
    name: CSRF_CONFIG.cookieName,
    options: {
      httpOnly: false, // Client needs to read this for AJAX requests
      secure: isProduction,
      sameSite: 'lax' as const,
      path: '/',
      maxAge: CSRF_CONFIG.maxAge / 1000, // Convert to seconds
    },
  }
}

/**
 * CSRF protection utilities for React components
 */
export const CSRFUtils = {
  /**
   * Get CSRF token from meta tag or cookie
   */
  getTokenFromDOM(): string | null {
    // Try meta tag first
    const metaTag = document.querySelector('meta[name="csrf-token"]')
    if (metaTag) {
      return metaTag.getAttribute('content')
    }
    
    // Try cookie
    const cookies = document.cookie.split(';')
    for (const cookie of cookies) {
      const [name, value] = cookie.trim().split('=')
      if (name === CSRF_CONFIG.cookieName) {
        return decodeURIComponent(value)
      }
    }
    
    return null
  },
  
  /**
   * Add CSRF token to fetch headers
   */
  addCSRFHeaders(headers: HeadersInit = {}): HeadersInit {
    const token = this.getTokenFromDOM()
    if (token) {
      return {
        ...headers,
        [CSRF_CONFIG.headerName]: token,
      }
    }
    return headers
  },
  
  /**
   * Create form data with CSRF token
   */
  addCSRFToFormData(formData: FormData): FormData {
    const token = this.getTokenFromDOM()
    if (token) {
      formData.append(CSRF_CONFIG.formFieldName, token)
    }
    return formData
  },
}
