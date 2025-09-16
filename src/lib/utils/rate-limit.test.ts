/**
 * Unit tests for rate limiting utility
 */

// Mock the global Request object for testing
global.Request = class MockRequest {
  headers: { get: (name: string) => string | null }

  constructor(url: string, options?: { headers?: Record<string, string> }) {
    const headerMap = new Map<string, string>()
    if (options?.headers) {
      Object.entries(options.headers).forEach(([key, value]) => {
        headerMap.set(key.toLowerCase(), value)
      })
    }

    this.headers = {
      get: (name: string) => headerMap.get(name.toLowerCase()) || null
    }
  }
} as any

import {
  RateLimiter,
  createLoginRateLimiter,
  createRegistrationRateLimiter,
  createPasswordResetRateLimiter,
  getClientIP,
  cleanupExpiredAttempts,
  RATE_LIMIT_CONFIGS,
} from './rate-limit'

describe('RateLimiter', () => {
  let rateLimiter: RateLimiter
  const testIdentifier = `test-${Date.now()}-${Math.random()}`

  beforeEach(() => {
    // Create a rate limiter with small limits for testing
    rateLimiter = new RateLimiter({
      maxAttempts: 3,
      windowMs: 1000, // 1 second
    })
  })

  describe('checkLimit', () => {
    it('should allow requests within the limit', () => {
      const result = rateLimiter.checkLimit(testIdentifier)

      expect(result.allowed).toBe(true)
      expect(result.remaining).toBe(3)
      expect(result.totalAttempts).toBe(0)
    })

    it('should track attempts correctly', () => {
      const id = `${testIdentifier}-track`
      rateLimiter.recordAttempt(id)
      const result = rateLimiter.checkLimit(id)

      expect(result.allowed).toBe(true)
      expect(result.remaining).toBe(2)
      expect(result.totalAttempts).toBe(1)
    })

    it('should block requests when limit is exceeded', () => {
      const id = `${testIdentifier}-block`
      // Record maximum attempts
      for (let i = 0; i < 3; i++) {
        rateLimiter.recordAttempt(id)
      }

      const result = rateLimiter.checkLimit(id)

      expect(result.allowed).toBe(false)
      expect(result.remaining).toBe(0)
      expect(result.totalAttempts).toBe(3)
    })

    it('should handle different identifiers separately', () => {
      const id1 = `${testIdentifier}-sep1`
      const id2 = `${testIdentifier}-sep2`

      rateLimiter.recordAttempt(id1)
      rateLimiter.recordAttempt(id1)
      rateLimiter.recordAttempt(id2)

      const result1 = rateLimiter.checkLimit(id1)
      const result2 = rateLimiter.checkLimit(id2)

      expect(result1.totalAttempts).toBe(2)
      expect(result2.totalAttempts).toBe(1)
    })

    it('should reset after time window expires', async () => {
      const id = `${testIdentifier}-reset`
      // Record attempts
      rateLimiter.recordAttempt(id)
      rateLimiter.recordAttempt(id)

      let result = rateLimiter.checkLimit(id)
      expect(result.totalAttempts).toBe(2)

      // Wait for window to expire
      await new Promise(resolve => setTimeout(resolve, 1100))

      result = rateLimiter.checkLimit(id)
      expect(result.totalAttempts).toBe(0)
      expect(result.allowed).toBe(true)
    })
  })

  describe('recordAttempt', () => {
    it('should record attempts correctly', () => {
      const id = `${testIdentifier}-record`
      rateLimiter.recordAttempt(id)
      rateLimiter.recordAttempt(id)

      const count = rateLimiter.getAttemptCount(id)
      expect(count).toBe(2)
    })

    it('should clean up old attempts automatically', async () => {
      const id = `${testIdentifier}-cleanup`
      rateLimiter.recordAttempt(id)

      // Wait for window to expire
      await new Promise(resolve => setTimeout(resolve, 1100))

      rateLimiter.recordAttempt(id) // This should trigger cleanup

      const count = rateLimiter.getAttemptCount(id)
      expect(count).toBe(1) // Only the new attempt should remain
    })
  })

  describe('resetAttempts', () => {
    it('should reset attempts for a specific identifier', () => {
      const id = `${testIdentifier}-reset-test`
      rateLimiter.recordAttempt(id)
      rateLimiter.recordAttempt(id)

      expect(rateLimiter.getAttemptCount(id)).toBe(2)

      rateLimiter.resetAttempts(id)

      expect(rateLimiter.getAttemptCount(id)).toBe(0)
    })
  })

  describe('getAttemptCount', () => {
    it('should return correct attempt count', () => {
      const id = `${testIdentifier}-count`
      expect(rateLimiter.getAttemptCount(id)).toBe(0)

      rateLimiter.recordAttempt(id)
      expect(rateLimiter.getAttemptCount(id)).toBe(1)

      rateLimiter.recordAttempt(id)
      expect(rateLimiter.getAttemptCount(id)).toBe(2)
    })
  })
})

describe('Rate Limiter Factory Functions', () => {
  it('should create login rate limiter with correct config', () => {
    const limiter = createLoginRateLimiter()
    expect(limiter).toBeInstanceOf(RateLimiter)
  })

  it('should create registration rate limiter with correct config', () => {
    const limiter = createRegistrationRateLimiter()
    expect(limiter).toBeInstanceOf(RateLimiter)
  })

  it('should create password reset rate limiter with correct config', () => {
    const limiter = createPasswordResetRateLimiter()
    expect(limiter).toBeInstanceOf(RateLimiter)
  })
})

describe('getClientIP', () => {
  it('should extract IP from x-forwarded-for header', () => {
    const request = new Request('http://localhost', {
      headers: {
        'x-forwarded-for': '192.168.1.1, 10.0.0.1',
      },
    })
    
    const ip = getClientIP(request)
    expect(ip).toBe('192.168.1.1')
  })

  it('should extract IP from x-real-ip header', () => {
    const request = new Request('http://localhost', {
      headers: {
        'x-real-ip': '192.168.1.2',
      },
    })
    
    const ip = getClientIP(request)
    expect(ip).toBe('192.168.1.2')
  })

  it('should extract IP from cf-connecting-ip header', () => {
    const request = new Request('http://localhost', {
      headers: {
        'cf-connecting-ip': '192.168.1.3',
      },
    })
    
    const ip = getClientIP(request)
    expect(ip).toBe('192.168.1.3')
  })

  it('should fallback to default IP when no headers present', () => {
    const request = new Request('http://localhost')
    
    const ip = getClientIP(request)
    expect(ip).toBe('127.0.0.1')
  })

  it('should prioritize x-forwarded-for over other headers', () => {
    const request = new Request('http://localhost', {
      headers: {
        'x-forwarded-for': '192.168.1.1',
        'x-real-ip': '192.168.1.2',
        'cf-connecting-ip': '192.168.1.3',
      },
    })
    
    const ip = getClientIP(request)
    expect(ip).toBe('192.168.1.1')
  })
})

describe('RATE_LIMIT_CONFIGS', () => {
  it('should have correct login config', () => {
    expect(RATE_LIMIT_CONFIGS.LOGIN.maxAttempts).toBe(10)
    expect(RATE_LIMIT_CONFIGS.LOGIN.windowMs).toBe(60 * 1000)
  })

  it('should have correct registration config', () => {
    expect(RATE_LIMIT_CONFIGS.REGISTRATION.maxAttempts).toBe(5)
    expect(RATE_LIMIT_CONFIGS.REGISTRATION.windowMs).toBe(60 * 1000)
  })

  it('should have correct password reset config', () => {
    expect(RATE_LIMIT_CONFIGS.PASSWORD_RESET.maxAttempts).toBe(3)
    expect(RATE_LIMIT_CONFIGS.PASSWORD_RESET.windowMs).toBe(60 * 1000)
  })
})

describe('cleanupExpiredAttempts', () => {
  it('should clean up expired attempts', async () => {
    const limiter = new RateLimiter({
      maxAttempts: 5,
      windowMs: 100, // Very short window for testing
    })

    const id = `${Date.now()}-cleanup-test`
    limiter.recordAttempt(id)
    expect(limiter.getAttemptCount(id)).toBe(1)

    // Wait for attempts to expire
    await new Promise(resolve => setTimeout(resolve, 200))

    cleanupExpiredAttempts()
    expect(limiter.getAttemptCount(id)).toBe(0)
  })
})
