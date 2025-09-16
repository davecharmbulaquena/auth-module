/**
 * Unit tests for security middleware
 */

import { NextResponse } from 'next/server'
import {
  addSecurityHeaders,
  validateOrigin,
  generateCSRFToken,
  SecurityUtils,
} from './security'

// Simple tests for security utilities
describe('Security Utilities', () => {
  beforeEach(() => {
    // Reset environment for each test
    process.env.NODE_ENV = 'test'
  })

  describe('addSecurityHeaders', () => {
    it('should add all required security headers', () => {
      const response = new NextResponse()
      const secureResponse = addSecurityHeaders(response)

      expect(secureResponse.headers.get('X-Frame-Options')).toBe('DENY')
      expect(secureResponse.headers.get('X-Content-Type-Options')).toBe('nosniff')
      expect(secureResponse.headers.get('X-XSS-Protection')).toBe('1; mode=block')
      expect(secureResponse.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
      expect(secureResponse.headers.get('Content-Security-Policy')).toContain("default-src 'self'")
      expect(secureResponse.headers.get('Permissions-Policy')).toContain('camera=()')
    })

    it('should add HSTS header in production', () => {
      process.env.NODE_ENV = 'production'

      const response = new NextResponse()
      const secureResponse = addSecurityHeaders(response)

      expect(secureResponse.headers.get('Strict-Transport-Security')).toContain('max-age=63072000')
    })
  })

  describe('validateOrigin', () => {
    it('should allow requests from allowed origins', () => {
      // Mock request with origin header
      const mockRequest = {
        headers: {
          get: (name: string) => name === 'origin' ? 'https://trusted.com' : null
        }
      } as any

      const isValid = validateOrigin(mockRequest, ['https://trusted.com'])

      expect(isValid).toBe(true)
    })

    it('should block requests from disallowed origins', () => {
      const mockRequest = {
        headers: {
          get: (name: string) => name === 'origin' ? 'https://malicious.com' : null
        }
      } as any

      const isValid = validateOrigin(mockRequest, ['https://trusted.com'])

      expect(isValid).toBe(false)
    })

    it('should support wildcard subdomains', () => {
      const mockRequest = {
        headers: {
          get: (name: string) => name === 'origin' ? 'https://sub.trusted.com' : null
        }
      } as any

      const isValid = validateOrigin(mockRequest, ['*.trusted.com'])

      expect(isValid).toBe(true)
    })
  })

  describe('generateCSRFToken', () => {
    it('should generate a token', () => {
      const token = generateCSRFToken()

      expect(token).toBeTruthy()
      expect(typeof token).toBe('string')
      expect(token.length).toBeGreaterThan(10)
    })

    it('should generate unique tokens', () => {
      const token1 = generateCSRFToken()
      const token2 = generateCSRFToken()

      expect(token1).not.toBe(token2)
    })
  })

  describe('SecurityUtils', () => {
    describe('isTrustedRequest', () => {
      it('should trust requests with normal user agents', () => {
        const mockRequest = {
          headers: {
            get: (name: string) => {
              if (name === 'user-agent') return 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
              if (name === 'origin') return 'https://example.com'
              if (name === 'referer') return 'https://example.com/page'
              return null
            }
          }
        } as any

        const isTrusted = SecurityUtils.isTrustedRequest(mockRequest)

        expect(isTrusted).toBe(true)
      })

      it('should not trust requests with bot user agents', () => {
        const mockRequest = {
          headers: {
            get: (name: string) => name === 'user-agent' ? 'Googlebot/2.1' : null
          }
        } as any

        const isTrusted = SecurityUtils.isTrustedRequest(mockRequest)

        expect(isTrusted).toBe(false)
      })

      it('should not trust requests without user agent', () => {
        const mockRequest = {
          headers: {
            get: () => null
          }
        } as any

        const isTrusted = SecurityUtils.isTrustedRequest(mockRequest)

        expect(isTrusted).toBe(false)
      })
    })

    describe('sanitizeInput', () => {
      it('should remove dangerous characters', () => {
        const input = '<script>alert("xss")</script>'
        const sanitized = SecurityUtils.sanitizeInput(input)

        expect(sanitized).not.toContain('<')
        expect(sanitized).not.toContain('>')
      })

      it('should remove javascript protocols', () => {
        const input = 'javascript:alert("xss")'
        const sanitized = SecurityUtils.sanitizeInput(input)

        expect(sanitized).not.toContain('javascript:')
      })

      it('should remove event handlers', () => {
        const input = 'onclick=alert("xss")'
        const sanitized = SecurityUtils.sanitizeInput(input)

        expect(sanitized).not.toContain('onclick=')
      })
    })

    describe('isSuspiciousIP', () => {
      it('should flag localhost IPs as suspicious in production', () => {
        const isSuspicious = SecurityUtils.isSuspiciousIP('127.0.0.1')

        expect(isSuspicious).toBe(true)
      })

      it('should flag invalid IPs', () => {
        const isSuspicious = SecurityUtils.isSuspiciousIP('0.0.0.1')

        expect(isSuspicious).toBe(true)
      })

      it('should allow normal IPs', () => {
        const isSuspicious = SecurityUtils.isSuspiciousIP('192.168.1.1')

        expect(isSuspicious).toBe(false)
      })
    })
  })
})
