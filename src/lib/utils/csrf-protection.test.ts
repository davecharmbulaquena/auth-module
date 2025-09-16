/**
 * Unit tests for CSRF protection utilities
 */

// Mock NextRequest for testing
class MockNextRequest {
  headers: Map<string, string>
  cookies: Map<string, { value: string }>
  nextUrl: { pathname: string; protocol: string }
  method: string

  constructor(
    url: string,
    options?: {
      headers?: Record<string, string>
      cookies?: Record<string, string>
      method?: string
    }
  ) {
    this.headers = new Map()
    this.cookies = new Map()
    
    if (options?.headers) {
      Object.entries(options.headers).forEach(([key, value]) => {
        this.headers.set(key.toLowerCase(), value)
      })
    }
    
    if (options?.cookies) {
      Object.entries(options.cookies).forEach(([key, value]) => {
        this.cookies.set(key, { value })
      })
    }
    
    const urlObj = new URL(url)
    this.nextUrl = {
      pathname: urlObj.pathname,
      protocol: urlObj.protocol,
    }
    
    this.method = options?.method || 'GET'
  }

  get(name: string): string | null {
    return this.headers.get(name.toLowerCase()) || null
  }
}

import {
  generateCSRFToken,
  createCSRFTokenWithTimestamp,
  validateCSRFToken,
  extractCSRFToken,
  requiresCSRFProtection,
  validateOriginHeader,
  validateCSRFForAPI,
  CSRFProtection,
  CSRFUtils,
  CSRF_CONFIG,
} from './csrf-protection'

describe('CSRF Protection', () => {
  beforeEach(() => {
    // Clear CSRF tokens before each test
    CSRFProtection.clearAllTokens()
  })

  describe('generateCSRFToken', () => {
    it('should generate a token of correct length', () => {
      const token = generateCSRFToken()
      
      expect(token).toBeTruthy()
      expect(typeof token).toBe('string')
      expect(token.length).toBe(CSRF_CONFIG.tokenLength)
    })

    it('should generate unique tokens', () => {
      const token1 = generateCSRFToken()
      const token2 = generateCSRFToken()
      
      expect(token1).not.toBe(token2)
    })

    it('should generate tokens without hyphens', () => {
      const token = generateCSRFToken()
      
      expect(token).not.toContain('-')
    })
  })

  describe('createCSRFTokenWithTimestamp', () => {
    it('should create token with timestamp and expiration', () => {
      const result = createCSRFTokenWithTimestamp()
      
      expect(result.token).toBeTruthy()
      expect(result.timestamp).toBeGreaterThan(0)
      expect(result.expires).toBeGreaterThan(result.timestamp)
      expect(result.expires - result.timestamp).toBe(CSRF_CONFIG.maxAge)
    })
  })

  describe('validateCSRFToken', () => {
    it('should validate matching tokens within time limit', () => {
      const token = 'test-token'
      const timestamp = Date.now()
      
      const result = validateCSRFToken(token, token, timestamp)
      
      expect(result.valid).toBe(true)
      expect(result.reason).toBeUndefined()
    })

    it('should reject mismatched tokens', () => {
      const timestamp = Date.now()
      
      const result = validateCSRFToken('token1', 'token2', timestamp)
      
      expect(result.valid).toBe(false)
      expect(result.reason).toBe('Invalid CSRF token')
    })

    it('should reject expired tokens', () => {
      const token = 'test-token'
      const timestamp = Date.now() - CSRF_CONFIG.maxAge - 1000 // Expired
      
      const result = validateCSRFToken(token, token, timestamp)
      
      expect(result.valid).toBe(false)
      expect(result.reason).toBe('CSRF token expired')
    })

    it('should reject missing tokens', () => {
      const timestamp = Date.now()
      
      const result1 = validateCSRFToken('', 'token', timestamp)
      const result2 = validateCSRFToken('token', '', timestamp)
      
      expect(result1.valid).toBe(false)
      expect(result1.reason).toBe('Missing CSRF token')
      expect(result2.valid).toBe(false)
      expect(result2.reason).toBe('Missing CSRF token')
    })
  })

  describe('extractCSRFToken', () => {
    it('should extract token from header', () => {
      const request = new MockNextRequest('https://example.com/api/test', {
        headers: {
          [CSRF_CONFIG.headerName]: 'header-token',
        },
      }) as any
      
      const token = extractCSRFToken(request)
      
      expect(token).toBe('header-token')
    })

    it('should extract token from cookie if header not present', () => {
      const request = new MockNextRequest('https://example.com/api/test', {
        cookies: {
          [CSRF_CONFIG.cookieName]: 'cookie-token',
        },
      }) as any
      
      const token = extractCSRFToken(request)
      
      expect(token).toBe('cookie-token')
    })

    it('should prefer header over cookie', () => {
      const request = new MockNextRequest('https://example.com/api/test', {
        headers: {
          [CSRF_CONFIG.headerName]: 'header-token',
        },
        cookies: {
          [CSRF_CONFIG.cookieName]: 'cookie-token',
        },
      }) as any
      
      const token = extractCSRFToken(request)
      
      expect(token).toBe('header-token')
    })

    it('should return null if no token found', () => {
      const request = new MockNextRequest('https://example.com/api/test') as any
      
      const token = extractCSRFToken(request)
      
      expect(token).toBeNull()
    })
  })

  describe('requiresCSRFProtection', () => {
    it('should require protection for state-changing methods', () => {
      const methods = ['POST', 'PUT', 'PATCH', 'DELETE']
      
      methods.forEach(method => {
        const request = new MockNextRequest('https://example.com/api/test', {
          method,
        }) as any
        
        expect(requiresCSRFProtection(request)).toBe(true)
      })
    })

    it('should not require protection for safe methods', () => {
      const methods = ['GET', 'HEAD', 'OPTIONS']
      
      methods.forEach(method => {
        const request = new MockNextRequest('https://example.com/api/test', {
          method,
        }) as any
        
        expect(requiresCSRFProtection(request)).toBe(false)
      })
    })

    it('should skip NextAuth routes', () => {
      const request = new MockNextRequest('https://example.com/api/auth/signin', {
        method: 'POST',
      }) as any
      
      expect(requiresCSRFProtection(request)).toBe(false)
    })

    it('should skip webhook routes', () => {
      const request = new MockNextRequest('https://example.com/api/webhook/stripe', {
        method: 'POST',
      }) as any
      
      expect(requiresCSRFProtection(request)).toBe(false)
    })

    it('should skip routes with explicit opt-out header', () => {
      const request = new MockNextRequest('https://example.com/api/test', {
        method: 'POST',
        headers: {
          'x-csrf-skip': 'true',
        },
      }) as any
      
      expect(requiresCSRFProtection(request)).toBe(false)
    })
  })

  describe('CSRFProtection class', () => {
    it('should generate and validate tokens for sessions', () => {
      const sessionId = 'test-session'
      
      // Generate token
      const token = CSRFProtection.generateTokenForSession(sessionId)
      expect(token).toBeTruthy()
      expect(token.length).toBe(CSRF_CONFIG.tokenLength)
      
      // Validate token
      const validation = CSRFProtection.validateTokenForSession(sessionId, token)
      expect(validation.valid).toBe(true)
    })

    it('should reject invalid tokens', () => {
      const sessionId = 'test-session'
      
      // Generate token
      CSRFProtection.generateTokenForSession(sessionId)
      
      // Try to validate with wrong token
      const validation = CSRFProtection.validateTokenForSession(sessionId, 'wrong-token')
      expect(validation.valid).toBe(false)
      expect(validation.reason).toBe('Invalid CSRF token')
    })

    it('should reject tokens for non-existent sessions', () => {
      const validation = CSRFProtection.validateTokenForSession('non-existent', 'any-token')
      expect(validation.valid).toBe(false)
      expect(validation.reason).toBe('No CSRF token found for session')
    })

    it('should remove token after successful validation (single use)', () => {
      const sessionId = 'test-session'
      
      // Generate token
      const token = CSRFProtection.generateTokenForSession(sessionId)
      
      // First validation should succeed
      const validation1 = CSRFProtection.validateTokenForSession(sessionId, token)
      expect(validation1.valid).toBe(true)
      
      // Second validation should fail (token consumed)
      const validation2 = CSRFProtection.validateTokenForSession(sessionId, token)
      expect(validation2.valid).toBe(false)
    })

    it('should track token count', () => {
      expect(CSRFProtection.getTokenCount()).toBe(0)
      
      CSRFProtection.generateTokenForSession('session1')
      expect(CSRFProtection.getTokenCount()).toBe(1)
      
      CSRFProtection.generateTokenForSession('session2')
      expect(CSRFProtection.getTokenCount()).toBe(2)
    })

    it('should clear all tokens', () => {
      CSRFProtection.generateTokenForSession('session1')
      CSRFProtection.generateTokenForSession('session2')
      expect(CSRFProtection.getTokenCount()).toBe(2)
      
      CSRFProtection.clearAllTokens()
      expect(CSRFProtection.getTokenCount()).toBe(0)
    })
  })
})
