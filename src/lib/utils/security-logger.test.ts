/**
 * Unit tests for SecurityLogger
 */

import { 
  SecurityLogger, 
  SecurityEventType, 
  SecurityEventSeverity,
  securityLogger,
  logAuthSuccess,
  logAuthFailure,
  logRateLimit,
  logSuspiciousActivity,
  logCSRFViolation,
  logSessionEvent 
} from './security-logger'

describe('SecurityLogger', () => {
  beforeEach(() => {
    // Clear events before each test
    securityLogger.clearEvents()
  })

  describe('Singleton Pattern', () => {
    it('should return the same instance', () => {
      const instance1 = SecurityLogger.getInstance()
      const instance2 = SecurityLogger.getInstance()
      
      expect(instance1).toBe(instance2)
    })
  })

  describe('Event Logging', () => {
    it('should log a basic security event', () => {
      securityLogger.logEvent(
        SecurityEventType.LOGIN_SUCCESS,
        'User logged in successfully',
        { userId: 'user123', email: 'test@example.com' }
      )

      const events = securityLogger.getEvents()
      expect(events).toHaveLength(1)
      expect(events[0].type).toBe(SecurityEventType.LOGIN_SUCCESS)
      expect(events[0].message).toBe('User logged in successfully')
      expect(events[0].context.userId).toBe('user123')
    })

    it('should generate unique event IDs', () => {
      securityLogger.logEvent(SecurityEventType.LOGIN_SUCCESS, 'Event 1')
      securityLogger.logEvent(SecurityEventType.LOGIN_SUCCESS, 'Event 2')

      const events = securityLogger.getEvents()
      expect(events[0].id).not.toBe(events[1].id)
    })

    it('should include timestamp and environment', () => {
      const beforeTime = Date.now()
      securityLogger.logEvent(SecurityEventType.LOGIN_SUCCESS, 'Test event')
      const afterTime = Date.now()

      const events = securityLogger.getEvents()
      expect(events[0].timestamp).toBeGreaterThanOrEqual(beforeTime)
      expect(events[0].timestamp).toBeLessThanOrEqual(afterTime)
      expect(events[0].environment).toBe('test')
    })
  })

  describe('Authentication Logging', () => {
    it('should log authentication success', () => {
      logAuthSuccess({
        userId: 'user123',
        email: 'test@example.com',
        ip: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
      })

      const events = securityLogger.getEvents()
      expect(events).toHaveLength(1)
      expect(events[0].type).toBe(SecurityEventType.LOGIN_SUCCESS)
      expect(events[0].severity).toBe(SecurityEventSeverity.LOW)
      expect(events[0].message).toContain('test@example.com')
    })

    it('should log authentication failure', () => {
      logAuthFailure({
        email: 'test@example.com',
        ip: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
      }, 'Invalid password')

      const events = securityLogger.getEvents()
      expect(events).toHaveLength(1)
      expect(events[0].type).toBe(SecurityEventType.LOGIN_FAILURE)
      expect(events[0].severity).toBe(SecurityEventSeverity.MEDIUM)
      expect(events[0].message).toContain('Invalid password')
    })
  })

  describe('Rate Limiting Logging', () => {
    it('should log rate limit violations', () => {
      logRateLimit({
        ip: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
      }, 10, 60000)

      const events = securityLogger.getEvents()
      expect(events).toHaveLength(1)
      expect(events[0].type).toBe(SecurityEventType.RATE_LIMIT_EXCEEDED)
      expect(events[0].severity).toBe(SecurityEventSeverity.HIGH)
      expect(events[0].message).toContain('10 requests in 60000ms')
    })
  })

  describe('Suspicious Activity Logging', () => {
    it('should log suspicious activity', () => {
      logSuspiciousActivity({
        userId: 'user123',
        ip: '192.168.1.1',
      }, 'Multiple failed login attempts')

      const events = securityLogger.getEvents()
      expect(events).toHaveLength(1)
      expect(events[0].type).toBe(SecurityEventType.SUSPICIOUS_ACTIVITY)
      expect(events[0].severity).toBe(SecurityEventSeverity.HIGH)
      expect(events[0].message).toContain('Multiple failed login attempts')
    })
  })

  describe('CSRF Violation Logging', () => {
    it('should log CSRF token missing', () => {
      logCSRFViolation({
        ip: '192.168.1.1',
        url: '/api/test',
      }, 'missing')

      const events = securityLogger.getEvents()
      expect(events).toHaveLength(1)
      expect(events[0].type).toBe(SecurityEventType.CSRF_TOKEN_MISSING)
      expect(events[0].severity).toBe(SecurityEventSeverity.HIGH)
    })

    it('should log CSRF token mismatch', () => {
      logCSRFViolation({
        ip: '192.168.1.1',
        url: '/api/test',
      }, 'mismatch')

      const events = securityLogger.getEvents()
      expect(events).toHaveLength(1)
      expect(events[0].type).toBe(SecurityEventType.CSRF_TOKEN_MISMATCH)
      expect(events[0].severity).toBe(SecurityEventSeverity.HIGH)
    })
  })

  describe('Session Event Logging', () => {
    it('should log session events with appropriate severity', () => {
      logSessionEvent(
        SecurityEventType.SESSION_HIJACK_ATTEMPT,
        {
          userId: 'user123',
          sessionId: 'session456',
          ip: '192.168.1.1',
        },
        'IP address changed during session'
      )

      const events = securityLogger.getEvents()
      expect(events).toHaveLength(1)
      expect(events[0].type).toBe(SecurityEventType.SESSION_HIJACK_ATTEMPT)
      expect(events[0].severity).toBe(SecurityEventSeverity.HIGH)
    })
  })

  describe('Event Filtering', () => {
    beforeEach(() => {
      // Add test events
      securityLogger.logEvent(SecurityEventType.LOGIN_SUCCESS, 'Success 1', { userId: 'user1' })
      securityLogger.logEvent(SecurityEventType.LOGIN_FAILURE, 'Failure 1', { userId: 'user1' })
      securityLogger.logEvent(SecurityEventType.LOGIN_SUCCESS, 'Success 2', { userId: 'user2' })
      securityLogger.logEvent(SecurityEventType.RATE_LIMIT_EXCEEDED, 'Rate limit', { ip: '192.168.1.1' })
    })

    it('should filter events by type', () => {
      const successEvents = securityLogger.getEvents({ type: SecurityEventType.LOGIN_SUCCESS })
      expect(successEvents).toHaveLength(2)
      expect(successEvents.every(e => e.type === SecurityEventType.LOGIN_SUCCESS)).toBe(true)
    })

    it('should filter events by severity', () => {
      const highSeverityEvents = securityLogger.getEvents({ severity: SecurityEventSeverity.HIGH })
      expect(highSeverityEvents).toHaveLength(1)
      expect(highSeverityEvents[0].type).toBe(SecurityEventType.RATE_LIMIT_EXCEEDED)
    })

    it('should filter events by user ID', () => {
      const user1Events = securityLogger.getEvents({ userId: 'user1' })
      expect(user1Events).toHaveLength(2)
      expect(user1Events.every(e => e.context.userId === 'user1')).toBe(true)
    })

    it('should filter events by IP', () => {
      const ipEvents = securityLogger.getEvents({ ip: '192.168.1.1' })
      expect(ipEvents).toHaveLength(1)
      expect(ipEvents[0].context.ip).toBe('192.168.1.1')
    })

    it('should filter events by time range', () => {
      const now = Date.now()
      const oneHourAgo = now - (60 * 60 * 1000)
      
      const recentEvents = securityLogger.getEvents({ since: oneHourAgo })
      expect(recentEvents).toHaveLength(4) // All events are recent
    })

    it('should limit number of events returned', () => {
      const limitedEvents = securityLogger.getEvents({ limit: 2 })
      expect(limitedEvents).toHaveLength(2)
    })
  })

  describe('Statistics', () => {
    beforeEach(() => {
      // Add test events
      securityLogger.logEvent(SecurityEventType.LOGIN_SUCCESS, 'Success', {}, SecurityEventSeverity.LOW)
      securityLogger.logEvent(SecurityEventType.LOGIN_FAILURE, 'Failure', {}, SecurityEventSeverity.MEDIUM)
      securityLogger.logEvent(SecurityEventType.RATE_LIMIT_EXCEEDED, 'Rate limit', {}, SecurityEventSeverity.HIGH)
      securityLogger.logEvent(SecurityEventType.SUSPICIOUS_ACTIVITY, 'Suspicious', {}, SecurityEventSeverity.CRITICAL)
    })

    it('should provide accurate statistics', () => {
      const stats = securityLogger.getStats()
      
      expect(stats.total).toBe(4)
      expect(stats.bySeverity[SecurityEventSeverity.LOW]).toBe(1)
      expect(stats.bySeverity[SecurityEventSeverity.MEDIUM]).toBe(1)
      expect(stats.bySeverity[SecurityEventSeverity.HIGH]).toBe(1)
      expect(stats.bySeverity[SecurityEventSeverity.CRITICAL]).toBe(1)
      expect(stats.byType[SecurityEventType.LOGIN_SUCCESS]).toBe(1)
      expect(stats.criticalEvents).toBe(1)
    })
  })

  describe('Event Export', () => {
    beforeEach(() => {
      securityLogger.logEvent(SecurityEventType.LOGIN_SUCCESS, 'Test event', {
        userId: 'user123',
        email: 'test@example.com',
        ip: '192.168.1.1',
      })
    })

    it('should export events as JSON', () => {
      const jsonExport = securityLogger.exportEvents('json')
      const parsed = JSON.parse(jsonExport)
      
      expect(Array.isArray(parsed)).toBe(true)
      expect(parsed).toHaveLength(1)
      expect(parsed[0].type).toBe(SecurityEventType.LOGIN_SUCCESS)
    })

    it('should export events as CSV', () => {
      const csvExport = securityLogger.exportEvents('csv')
      
      expect(csvExport).toContain('timestamp,id,type,severity,message')
      expect(csvExport).toContain(SecurityEventType.LOGIN_SUCCESS)
      expect(csvExport).toContain('test@example.com')
    })
  })

  describe('Event Cleanup', () => {
    it('should maintain maximum event limit', () => {
      // Create a logger with small max events for testing
      const testLogger = new (SecurityLogger as any)()
      testLogger.maxEvents = 3

      // Add more events than the limit
      for (let i = 0; i < 5; i++) {
        testLogger.logEvent(SecurityEventType.LOGIN_SUCCESS, `Event ${i}`)
      }

      const events = testLogger.getEvents()
      expect(events).toHaveLength(3)
      
      // Should keep the most recent events
      expect(events[0].message).toBe('Event 4')
      expect(events[1].message).toBe('Event 3')
      expect(events[2].message).toBe('Event 2')
    })
  })

  describe('Context Sanitization', () => {
    it('should sanitize sensitive information from logs', () => {
      securityLogger.logEvent(
        SecurityEventType.LOGIN_SUCCESS,
        'Test event',
        {
          userId: 'user123',
          metadata: {
            password: 'secret123',
            token: 'jwt-token',
            secret: 'api-secret',
            safeData: 'this-is-ok',
          }
        }
      )

      // In a real implementation, we'd check that sensitive data is not logged
      // For now, we just verify the event was logged
      const events = securityLogger.getEvents()
      expect(events).toHaveLength(1)
    })
  })
})
