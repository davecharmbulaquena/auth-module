/**
 * Unit tests for secure error handler
 */

// Mock Response for testing
global.Response = class MockResponse {
  status: number
  headers: Map<string, string>
  body: string

  constructor(body: string, init?: { status?: number; headers?: Record<string, string> }) {
    this.body = body
    this.status = init?.status || 200
    this.headers = new Map()

    if (init?.headers) {
      Object.entries(init.headers).forEach(([key, value]) => {
        this.headers.set(key, value)
      })
    }
  }

  get(name: string): string | null {
    return this.headers.get(name) || null
  }
} as any

import {
  SecureErrorHandler,
  ErrorUtils,
  ErrorCategory,
  ErrorSeverity,
  GENERIC_ERROR_MESSAGES,
} from './error-handler'

describe('SecureErrorHandler', () => {
  beforeEach(() => {
    // Mock console methods to avoid noise in tests
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    jest.spyOn(console, 'info').mockImplementation(() => {})
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  describe('createError', () => {
    it('should create a secure error with generic message', () => {
      const error = SecureErrorHandler.createError(
        ErrorCategory.AUTHENTICATION,
        'Detailed internal message',
        { userId: '123' }
      )

      expect(error.category).toBe(ErrorCategory.AUTHENTICATION)
      expect(error.userMessage).toBe(GENERIC_ERROR_MESSAGES[ErrorCategory.AUTHENTICATION].userMessage)
      expect(error.internalMessage).toBe('Detailed internal message')
      expect(error.statusCode).toBe(401)
      expect(error.context).toEqual({ userId: '123' })
      expect(error.id).toMatch(/^err_/)
      expect(error.timestamp).toBeInstanceOf(Date)
    })

    it('should sanitize sensitive information from context', () => {
      const error = SecureErrorHandler.createError(
        ErrorCategory.VALIDATION,
        'Validation failed',
        {
          email: 'user@example.com',
          password: 'secret123',
          token: 'jwt-token',
          normalField: 'safe-value',
        }
      )

      expect(error.context?.email).toBe('user@example.com')
      expect(error.context?.password).toBe('[REDACTED]')
      expect(error.context?.token).toBe('[REDACTED]')
      expect(error.context?.normalField).toBe('safe-value')
    })

    it('should truncate long strings in context', () => {
      const longString = 'a'.repeat(150)
      const error = SecureErrorHandler.createError(
        ErrorCategory.SERVER_ERROR,
        'Server error',
        { longField: longString }
      )

      expect(error.context?.longField).toHaveLength(103) // 100 chars + '...'
      expect(error.context?.longField).toMatch(/\.\.\.$/) // ends with ...
    })

    it('should log errors based on severity', () => {
      const consoleSpy = jest.spyOn(console, 'error')

      SecureErrorHandler.createError(
        ErrorCategory.SERVER_ERROR,
        'Critical error',
        {},
        ErrorSeverity.CRITICAL
      )

      expect(consoleSpy).toHaveBeenCalledWith(
        '🚨 CRITICAL ERROR:',
        expect.objectContaining({
          category: ErrorCategory.SERVER_ERROR,
          severity: ErrorSeverity.CRITICAL,
        })
      )
    })

    it('should not log low severity errors', () => {
      const consoleSpy = jest.spyOn(console, 'info')

      SecureErrorHandler.createError(
        ErrorCategory.VALIDATION,
        'Validation error',
        {},
        ErrorSeverity.LOW
      )

      expect(consoleSpy).not.toHaveBeenCalled()
    })
  })

  describe('convenience methods', () => {
    it('should create authentication error', () => {
      const error = SecureErrorHandler.authenticationError('Login failed')

      expect(error.category).toBe(ErrorCategory.AUTHENTICATION)
      expect(error.statusCode).toBe(401)
      expect(error.severity).toBe(ErrorSeverity.MEDIUM)
    })

    it('should create authorization error', () => {
      const error = SecureErrorHandler.authorizationError('Access denied')

      expect(error.category).toBe(ErrorCategory.AUTHORIZATION)
      expect(error.statusCode).toBe(403)
    })

    it('should create validation error', () => {
      const error = SecureErrorHandler.validationError('Invalid input')

      expect(error.category).toBe(ErrorCategory.VALIDATION)
      expect(error.statusCode).toBe(400)
      expect(error.severity).toBe(ErrorSeverity.LOW)
    })

    it('should create rate limit error', () => {
      const error = SecureErrorHandler.rateLimitError('Too many requests')

      expect(error.category).toBe(ErrorCategory.RATE_LIMIT)
      expect(error.statusCode).toBe(429)
      expect(error.severity).toBe(ErrorSeverity.HIGH)
    })

    it('should create server error', () => {
      const error = SecureErrorHandler.serverError('Internal error')

      expect(error.category).toBe(ErrorCategory.SERVER_ERROR)
      expect(error.statusCode).toBe(500)
      expect(error.severity).toBe(ErrorSeverity.CRITICAL)
    })
  })

  describe('handleUnknownError', () => {
    it('should handle Error objects', () => {
      const originalError = new Error('Something went wrong')
      const error = SecureErrorHandler.handleUnknownError(originalError)

      expect(error.category).toBe(ErrorCategory.SERVER_ERROR)
      expect(error.internalMessage).toContain('Error: Something went wrong')
    })

    it('should handle string errors', () => {
      const error = SecureErrorHandler.handleUnknownError('String error')

      expect(error.internalMessage).toBe('String error')
    })

    it('should handle unknown error types', () => {
      const error = SecureErrorHandler.handleUnknownError({ weird: 'object' })

      expect(error.internalMessage).toContain('Unknown error type: object')
    })

    it('should include stack trace in development', () => {
      const originalEnv = process.env.NODE_ENV
      process.env.NODE_ENV = 'development'

      const originalError = new Error('Test error')
      const error = SecureErrorHandler.handleUnknownError(originalError)

      expect(error.context?.stack).toBeDefined()

      process.env.NODE_ENV = originalEnv
    })
  })

  describe('toApiResponse', () => {
    it('should convert error to safe API response', () => {
      const error = SecureErrorHandler.authenticationError('Login failed')
      const response = SecureErrorHandler.toApiResponse(error)

      expect(response).toEqual({
        error: GENERIC_ERROR_MESSAGES[ErrorCategory.AUTHENTICATION].userMessage,
        errorId: error.id,
        statusCode: 401,
      })
    })
  })
})

describe('ErrorUtils', () => {
  describe('isSafeError', () => {
    it('should identify safe errors', () => {
      const validationError = SecureErrorHandler.validationError('Invalid input')
      const rateLimitError = SecureErrorHandler.rateLimitError('Too many requests')

      expect(ErrorUtils.isSafeError(validationError)).toBe(true)
      expect(ErrorUtils.isSafeError(rateLimitError)).toBe(true)
    })

    it('should identify unsafe errors', () => {
      const serverError = SecureErrorHandler.serverError('Database connection failed')
      const authError = SecureErrorHandler.authenticationError('Invalid credentials')

      expect(ErrorUtils.isSafeError(serverError)).toBe(false)
      expect(ErrorUtils.isSafeError(authError)).toBe(false)
    })
  })

  describe('getSafeErrorMessage', () => {
    it('should return user message for secure errors', () => {
      const error = SecureErrorHandler.validationError('Invalid input')
      const message = ErrorUtils.getSafeErrorMessage(error)

      expect(message).toBe(GENERIC_ERROR_MESSAGES[ErrorCategory.VALIDATION].userMessage)
    })

    it('should return generic message for unknown errors', () => {
      const message = ErrorUtils.getSafeErrorMessage({ unknown: 'error' })

      expect(message).toBe(GENERIC_ERROR_MESSAGES[ErrorCategory.SERVER_ERROR].userMessage)
    })
  })

  describe('createErrorResponse', () => {
    it('should create proper error response', () => {
      const error = SecureErrorHandler.rateLimitError('Too many requests', {
        retryAfter: 60,
      })

      const response = ErrorUtils.createErrorResponse(error)

      expect(response.status).toBe(429)
      expect(response.headers.get('Content-Type')).toBe('application/json')
      expect(response.headers.get('X-Error-ID')).toBe(error.id)
      expect(response.headers.get('Retry-After')).toBe('60')
    })

    it('should include additional headers', () => {
      const error = SecureErrorHandler.validationError('Invalid input')
      const response = ErrorUtils.createErrorResponse(error, {
        'Custom-Header': 'custom-value',
      })

      expect(response.headers.get('Custom-Header')).toBe('custom-value')
    })
  })
})

describe('GENERIC_ERROR_MESSAGES', () => {
  it('should have messages for all error categories', () => {
    const categories = Object.values(ErrorCategory)
    
    categories.forEach(category => {
      expect(GENERIC_ERROR_MESSAGES[category]).toBeDefined()
      expect(GENERIC_ERROR_MESSAGES[category].userMessage).toBeTruthy()
      expect(GENERIC_ERROR_MESSAGES[category].statusCode).toBeGreaterThan(0)
    })
  })

  it('should not reveal sensitive information', () => {
    const messages = Object.values(GENERIC_ERROR_MESSAGES)
    
    messages.forEach(({ userMessage }) => {
      // Check that messages don't contain sensitive keywords
      const sensitiveKeywords = [
        'database',
        'sql',
        'internal',
        'stack',
        'trace',
        'exception',
        'null',
        'undefined',
        'password',
        'token',
        'secret',
      ]
      
      const lowerMessage = userMessage.toLowerCase()
      sensitiveKeywords.forEach(keyword => {
        expect(lowerMessage).not.toContain(keyword)
      })
    })
  })
})
