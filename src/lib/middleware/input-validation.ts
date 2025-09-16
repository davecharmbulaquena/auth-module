/**
 * Input validation middleware for API routes
 * Provides automatic input sanitization and validation
 */

import { NextRequest, NextResponse } from 'next/server'
import { inputSanitizer, ValidationRule } from '@/lib/utils/input-sanitizer'
import { SecureErrorHandler, ErrorUtils } from '@/lib/utils/error-handler'
import { securityLogger, SecurityEventType } from '@/lib/utils/security-logger'

export interface ValidationSchema {
  [fieldName: string]: ValidationRule
}

export interface ValidationMiddlewareOptions {
  schema: ValidationSchema
  sanitizeAll?: boolean
  logViolations?: boolean
  allowExtraFields?: boolean
}

/**
 * Input validation middleware
 */
export function createInputValidationMiddleware(options: ValidationMiddlewareOptions) {
  return async function validateInput(
    request: NextRequest,
    handler: (request: NextRequest, sanitizedData: Record<string, string>) => Promise<NextResponse>
  ): Promise<NextResponse> {
    try {
      // Get request body
      let body: any
      try {
        body = await request.json()
      } catch (error) {
        const secureError = SecureErrorHandler.validationError(
          'Invalid JSON in request body',
          {
            ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
            userAgent: request.headers.get('user-agent'),
            url: request.url,
          }
        )
        return ErrorUtils.createErrorResponse(secureError)
      }

      // Validate and sanitize inputs
      const result = inputSanitizer.sanitizeFormData(body, options.schema)

      if (!result.isValid) {
        // Log validation violations if enabled
        if (options.logViolations) {
          securityLogger.logEvent(
            SecurityEventType.SECURITY_HEADER_VIOLATION,
            `Input validation failed: ${Object.values(result.errors).flat().join(', ')}`,
            {
              ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
              userAgent: request.headers.get('user-agent') || 'unknown',
              url: request.url,
              method: request.method,
              metadata: {
                validationErrors: result.errors,
                originalData: sanitizeLogData(body),
              }
            }
          )
        }

        const error = SecureErrorHandler.validationError(
          'Input validation failed',
          {
            ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
            validationErrors: Object.entries(result.errors).map(([field, errors]) => ({
              field,
              message: errors[0], // Return first error for each field
            })),
          }
        )

        return ErrorUtils.createErrorResponse(error)
      }

      // Check for extra fields if not allowed
      if (!options.allowExtraFields) {
        const allowedFields = Object.keys(options.schema)
        const extraFields = Object.keys(body).filter(field => !allowedFields.includes(field))
        
        if (extraFields.length > 0) {
          if (options.logViolations) {
            securityLogger.logEvent(
              SecurityEventType.SECURITY_HEADER_VIOLATION,
              `Unexpected fields in request: ${extraFields.join(', ')}`,
              {
                ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
                userAgent: request.headers.get('user-agent') || 'unknown',
                url: request.url,
                method: request.method,
                metadata: { extraFields, allowedFields }
              }
            )
          }

          const error = SecureErrorHandler.validationError(
            'Unexpected fields in request',
            {
              ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
              extraFields,
            }
          )

          return ErrorUtils.createErrorResponse(error)
        }
      }

      // Call the handler with sanitized data
      return await handler(request, result.sanitizedData)
    } catch (error) {
      const secureError = SecureErrorHandler.handleUnknownError(error, {
        ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
        userAgent: request.headers.get('user-agent'),
        action: 'input_validation_middleware',
      })

      return ErrorUtils.createErrorResponse(secureError)
    }
  }
}

/**
 * Common validation schemas
 */
export const ValidationSchemas = {
  login: {
    email: {
      required: true,
      maxLength: 254,
      customValidator: (value: string) => {
        const emailResult = inputSanitizer.validateEmail(value)
        return emailResult.isValid ? true : emailResult.errors[0]
      }
    },
    password: {
      required: true,
      maxLength: 128,
      customValidator: (value: string) => {
        const passwordResult = inputSanitizer.validatePassword(value)
        return passwordResult.isValid ? true : passwordResult.errors[0]
      }
    }
  },

  register: {
    name: {
      required: true,
      minLength: 2,
      maxLength: 100,
      customValidator: (value: string) => {
        const nameResult = inputSanitizer.validateName(value)
        return nameResult.isValid ? true : nameResult.errors[0]
      }
    },
    email: {
      required: true,
      maxLength: 254,
      customValidator: (value: string) => {
        const emailResult = inputSanitizer.validateEmail(value)
        return emailResult.isValid ? true : emailResult.errors[0]
      }
    },
    password: {
      required: true,
      minLength: 8,
      maxLength: 128,
      customValidator: (value: string) => {
        const passwordResult = inputSanitizer.validatePassword(value)
        return passwordResult.isValid ? true : passwordResult.errors[0]
      }
    }
  },

  profile: {
    name: {
      required: false,
      minLength: 2,
      maxLength: 100,
      customValidator: (value: string) => {
        if (!value) return true // Optional field
        const nameResult = inputSanitizer.validateName(value)
        return nameResult.isValid ? true : nameResult.errors[0]
      }
    },
    email: {
      required: false,
      maxLength: 254,
      customValidator: (value: string) => {
        if (!value) return true // Optional field
        const emailResult = inputSanitizer.validateEmail(value)
        return emailResult.isValid ? true : emailResult.errors[0]
      }
    }
  },

  contact: {
    name: {
      required: true,
      minLength: 2,
      maxLength: 100,
    },
    email: {
      required: true,
      maxLength: 254,
      customValidator: (value: string) => {
        const emailResult = inputSanitizer.validateEmail(value)
        return emailResult.isValid ? true : emailResult.errors[0]
      }
    },
    message: {
      required: true,
      minLength: 10,
      maxLength: 1000,
      sanitize: true,
    }
  }
}

/**
 * Sanitize data for logging (remove sensitive information)
 */
function sanitizeLogData(data: any): any {
  if (!data || typeof data !== 'object') {
    return data
  }

  const sanitized = { ...data }
  const sensitiveFields = ['password', 'token', 'secret', 'key', 'auth']

  for (const field of sensitiveFields) {
    if (field in sanitized) {
      sanitized[field] = '[REDACTED]'
    }
  }

  return sanitized
}

/**
 * Validate query parameters
 */
export function validateQueryParams(
  searchParams: URLSearchParams,
  schema: ValidationSchema
): {
  isValid: boolean
  sanitizedParams: Record<string, string>
  errors: Record<string, string[]>
} {
  const params: Record<string, string> = {}
  
  // Convert URLSearchParams to object
  for (const [key, value] of searchParams.entries()) {
    params[key] = value
  }

  const result = inputSanitizer.sanitizeFormData(params, schema)
  return {
    isValid: result.isValid,
    sanitizedParams: result.sanitizedData,
    errors: result.errors
  }
}

/**
 * Validate and sanitize file uploads
 */
export interface FileValidationOptions {
  maxSize?: number // in bytes
  allowedTypes?: string[]
  allowedExtensions?: string[]
  sanitizeFilename?: boolean
}

export function validateFile(
  file: File,
  options: FileValidationOptions = {}
): {
  isValid: boolean
  sanitizedFilename?: string
  errors: string[]
} {
  const errors: string[] = []
  const {
    maxSize = 5 * 1024 * 1024, // 5MB default
    allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
    allowedExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp'],
    sanitizeFilename = true
  } = options

  // Check file size
  if (file.size > maxSize) {
    errors.push(`File size must be less than ${Math.round(maxSize / 1024 / 1024)}MB`)
  }

  // Check file type
  if (!allowedTypes.includes(file.type)) {
    errors.push(`File type ${file.type} is not allowed`)
  }

  // Check file extension
  const extension = '.' + file.name.split('.').pop()?.toLowerCase()
  if (!allowedExtensions.includes(extension)) {
    errors.push(`File extension ${extension} is not allowed`)
  }

  // Sanitize filename
  let sanitizedFilename = file.name
  if (sanitizeFilename) {
    sanitizedFilename = inputSanitizer.sanitizeString(file.name, {
      allowedChars: /a-zA-Z0-9._-/,
      maxLength: 255,
    })
    
    // Ensure filename is not empty after sanitization
    if (!sanitizedFilename) {
      sanitizedFilename = `file_${Date.now()}${extension}`
    }
  }

  return {
    isValid: errors.length === 0,
    sanitizedFilename,
    errors,
  }
}

/**
 * Rate limiting for validation failures
 */
const validationFailureTracker = new Map<string, { count: number; lastFailure: number }>()

export function trackValidationFailure(ip: string): boolean {
  const now = Date.now()
  const windowMs = 15 * 60 * 1000 // 15 minutes
  const maxFailures = 20

  const existing = validationFailureTracker.get(ip)
  
  if (!existing || now - existing.lastFailure > windowMs) {
    validationFailureTracker.set(ip, { count: 1, lastFailure: now })
    return false // Not rate limited
  }

  existing.count++
  existing.lastFailure = now

  if (existing.count > maxFailures) {
    // Log suspicious activity
    securityLogger.logEvent(
      SecurityEventType.SUSPICIOUS_ACTIVITY,
      `Excessive validation failures from IP: ${ip}`,
      {
        ip,
        metadata: { failureCount: existing.count, windowMs }
      }
    )
    return true // Rate limited
  }

  return false // Not rate limited
}
