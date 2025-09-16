/**
 * Secure error handling utility that provides generic error messages
 * while logging detailed information for debugging
 */

import { NextResponse } from 'next/server'

/**
 * Error categories for different types of errors
 */
export enum ErrorCategory {
  AUTHENTICATION = 'authentication',
  AUTHORIZATION = 'authorization',
  VALIDATION = 'validation',
  RATE_LIMIT = 'rate_limit',
  SERVER_ERROR = 'server_error',
  NETWORK_ERROR = 'network_error',
  NOT_FOUND = 'not_found',
  FORBIDDEN = 'forbidden',
}

/**
 * Error severity levels
 */
export enum ErrorSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

/**
 * Structured error interface
 */
export interface SecureError {
  /** Unique error ID for tracking */
  id: string
  /** Error category */
  category: ErrorCategory
  /** Error severity */
  severity: ErrorSeverity
  /** Generic message safe for users */
  userMessage: string
  /** Detailed message for logging (never sent to client) */
  internalMessage: string
  /** HTTP status code */
  statusCode: number
  /** Additional context for logging */
  context?: Record<string, any>
  /** Timestamp */
  timestamp: Date
  /** Whether to log this error */
  shouldLog: boolean
}

/**
 * Generic error messages that don't reveal sensitive information
 */
export const GENERIC_ERROR_MESSAGES = {
  [ErrorCategory.AUTHENTICATION]: {
    userMessage: 'Authentication failed. Please check your credentials and try again.',
    statusCode: 401,
  },
  [ErrorCategory.AUTHORIZATION]: {
    userMessage: 'You do not have permission to access this resource.',
    statusCode: 403,
  },
  [ErrorCategory.VALIDATION]: {
    userMessage: 'The information provided is invalid. Please check your input and try again.',
    statusCode: 400,
  },
  [ErrorCategory.RATE_LIMIT]: {
    userMessage: 'Too many requests. Please wait a moment and try again.',
    statusCode: 429,
  },
  [ErrorCategory.SERVER_ERROR]: {
    userMessage: 'An unexpected error occurred. Please try again later.',
    statusCode: 500,
  },
  [ErrorCategory.NETWORK_ERROR]: {
    userMessage: 'Network error. Please check your connection and try again.',
    statusCode: 503,
  },
  [ErrorCategory.NOT_FOUND]: {
    userMessage: 'The requested resource was not found.',
    statusCode: 404,
  },
  [ErrorCategory.FORBIDDEN]: {
    userMessage: 'Access to this resource is forbidden.',
    statusCode: 403,
  },
} as const

/**
 * Error handler class for creating and managing secure errors
 */
export class SecureErrorHandler {
  /**
   * Create a secure error with generic user message
   */
  static createError(
    category: ErrorCategory,
    internalMessage: string,
    context?: Record<string, any>,
    severity: ErrorSeverity = ErrorSeverity.MEDIUM
  ): SecureError {
    const errorId = this.generateErrorId()
    const genericError = GENERIC_ERROR_MESSAGES[category]
    
    const error: SecureError = {
      id: errorId,
      category,
      severity,
      userMessage: genericError.userMessage,
      internalMessage,
      statusCode: genericError.statusCode,
      context: this.sanitizeContext(context),
      timestamp: new Date(),
      shouldLog: severity !== ErrorSeverity.LOW,
    }

    // Log the error if needed
    if (error.shouldLog) {
      this.logError(error)
    }

    return error
  }

  /**
   * Create an authentication error
   */
  static authenticationError(
    internalMessage: string,
    context?: Record<string, any>
  ): SecureError {
    return this.createError(
      ErrorCategory.AUTHENTICATION,
      internalMessage,
      context,
      ErrorSeverity.MEDIUM
    )
  }

  /**
   * Create an authorization error
   */
  static authorizationError(
    internalMessage: string,
    context?: Record<string, any>
  ): SecureError {
    return this.createError(
      ErrorCategory.AUTHORIZATION,
      internalMessage,
      context,
      ErrorSeverity.MEDIUM
    )
  }

  /**
   * Create a validation error
   */
  static validationError(
    internalMessage: string,
    context?: Record<string, any>
  ): SecureError {
    return this.createError(
      ErrorCategory.VALIDATION,
      internalMessage,
      context,
      ErrorSeverity.LOW
    )
  }

  /**
   * Create a rate limit error
   */
  static rateLimitError(
    internalMessage: string,
    context?: Record<string, any>
  ): SecureError {
    return this.createError(
      ErrorCategory.RATE_LIMIT,
      internalMessage,
      context,
      ErrorSeverity.HIGH
    )
  }

  /**
   * Create a server error
   */
  static serverError(
    internalMessage: string,
    context?: Record<string, any>
  ): SecureError {
    return this.createError(
      ErrorCategory.SERVER_ERROR,
      internalMessage,
      context,
      ErrorSeverity.CRITICAL
    )
  }

  /**
   * Generate a unique error ID
   */
  private static generateErrorId(): string {
    const timestamp = Date.now().toString(36)
    const random = Math.random().toString(36).substring(2)
    return `err_${timestamp}_${random}`
  }

  /**
   * Sanitize context to remove sensitive information
   */
  private static sanitizeContext(context?: Record<string, any>): Record<string, any> {
    if (!context) return {}

    const sensitiveKeys = [
      'password',
      'token',
      'secret',
      'key',
      'authorization',
      'cookie',
      'session',
      'csrf',
      'api_key',
      'access_token',
      'refresh_token',
    ]

    const sanitized: Record<string, any> = {}

    for (const [key, value] of Object.entries(context)) {
      const lowerKey = key.toLowerCase()
      
      if (sensitiveKeys.some(sensitive => lowerKey.includes(sensitive))) {
        sanitized[key] = '[REDACTED]'
      } else if (typeof value === 'string' && value.length > 100) {
        // Truncate long strings
        sanitized[key] = value.substring(0, 100) + '...'
      } else if (typeof value === 'object' && value !== null) {
        // Recursively sanitize nested objects
        sanitized[key] = this.sanitizeContext(value)
      } else {
        sanitized[key] = value
      }
    }

    return sanitized
  }

  /**
   * Log error securely (detailed logging for internal use)
   */
  private static logError(error: SecureError): void {
    const logEntry = {
      errorId: error.id,
      category: error.category,
      severity: error.severity,
      message: error.internalMessage,
      statusCode: error.statusCode,
      context: error.context,
      timestamp: error.timestamp.toISOString(),
      environment: process.env.NODE_ENV,
      userAgent: error.context?.userAgent || 'unknown',
      ip: error.context?.ip || 'unknown',
    }

    // In production, you would send this to a logging service
    // For now, we'll use console with different levels based on severity
    switch (error.severity) {
      case ErrorSeverity.CRITICAL:
        console.error('🚨 CRITICAL ERROR:', logEntry)
        break
      case ErrorSeverity.HIGH:
        console.error('🔴 HIGH SEVERITY ERROR:', logEntry)
        break
      case ErrorSeverity.MEDIUM:
        console.warn('🟡 MEDIUM SEVERITY ERROR:', logEntry)
        break
      case ErrorSeverity.LOW:
        console.info('🔵 LOW SEVERITY ERROR:', logEntry)
        break
    }
  }

  /**
   * Convert error to safe response object for API responses
   */
  static toApiResponse(error: SecureError): {
    error: string
    errorId: string
    statusCode: number
  } {
    return {
      error: error.userMessage,
      errorId: error.id,
      statusCode: error.statusCode,
    }
  }

  /**
   * Handle unknown errors safely
   */
  static handleUnknownError(
    error: unknown,
    context?: Record<string, any>
  ): SecureError {
    let internalMessage = 'Unknown error occurred'
    
    if (error instanceof Error) {
      internalMessage = `${error.name}: ${error.message}`
      
      // Add stack trace to context in development
      if (process.env.NODE_ENV === 'development') {
        context = { ...context, stack: error.stack }
      }
    } else if (typeof error === 'string') {
      internalMessage = error
    } else {
      internalMessage = `Unknown error type: ${typeof error}`
    }

    return this.serverError(internalMessage, context)
  }
}

/**
 * Utility functions for common error scenarios
 */
export const ErrorUtils = {
  /**
   * Check if an error is safe to show to users
   */
  isSafeError(error: any): boolean {
    // Only show validation errors and user-friendly errors
    return error?.category === ErrorCategory.VALIDATION ||
           error?.category === ErrorCategory.NOT_FOUND ||
           error?.category === ErrorCategory.RATE_LIMIT
  },

  /**
   * Extract safe error message from any error
   */
  getSafeErrorMessage(error: any): string {
    if (error?.userMessage && error?.category) {
      return error.userMessage
    }
    
    // Default generic message for unknown errors
    return GENERIC_ERROR_MESSAGES[ErrorCategory.SERVER_ERROR].userMessage
  },

  /**
   * Create error response for API routes
   */
  createErrorResponse(error: SecureError, additionalHeaders?: Record<string, string>) {
    const response = SecureErrorHandler.toApiResponse(error)
    
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Error-ID': error.id,
      ...additionalHeaders,
    }

    // Add rate limit headers if applicable
    if (error.category === ErrorCategory.RATE_LIMIT && error.context?.retryAfter) {
      headers['Retry-After'] = error.context.retryAfter.toString()
    }

    return NextResponse.json(response, {
      status: error.statusCode,
      headers,
    })
  },
}
