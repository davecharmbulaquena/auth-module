import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { UserService } from '@/lib/user-service'
import { createRegistrationRateLimiter, getClientIP } from '@/lib/utils/rate-limit'
import { SecureErrorHandler, ErrorUtils } from '@/lib/utils/error-handler'
import {
  inputSanitizer,
  validateEmail,
  validatePassword,
  validateName,
  sanitizeForSecurity
} from '@/lib/utils/input-sanitizer'

// Registration validation schema
const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
})

export async function POST(request: NextRequest) {
  try {
    // Rate limiting check
    const rateLimiter = createRegistrationRateLimiter()
    const clientIP = getClientIP(request)
    const rateLimit = rateLimiter.checkLimit(clientIP)

    if (!rateLimit.allowed) {
      rateLimiter.recordAttempt(clientIP) // Record the blocked attempt

      const error = SecureErrorHandler.rateLimitError(
        `Registration rate limit exceeded for IP: ${clientIP}`,
        {
          ip: clientIP,
          remaining: rateLimit.remaining,
          resetTime: rateLimit.resetTime,
          retryAfter: Math.ceil(rateLimit.resetTime / 1000),
        }
      )

      return ErrorUtils.createErrorResponse(error, {
        'Retry-After': Math.ceil(rateLimit.resetTime / 1000).toString(),
        'X-RateLimit-Limit': '5',
        'X-RateLimit-Remaining': rateLimit.remaining.toString(),
        'X-RateLimit-Reset': new Date(Date.now() + rateLimit.resetTime).toISOString(),
      })
    }

    const body = await request.json()

    // Sanitize and validate inputs
    const nameValidation = validateName(body.name)
    const emailValidation = validateEmail(body.email)
    const passwordValidation = validatePassword(body.password)

    // Collect validation errors
    const validationErrors: Array<{ field: string; message: string }> = []

    if (!nameValidation.isValid) {
      validationErrors.push({ field: 'name', message: nameValidation.errors[0] })
    }

    if (!emailValidation.isValid) {
      validationErrors.push({ field: 'email', message: emailValidation.errors[0] })
    }

    if (!passwordValidation.isValid) {
      validationErrors.push({ field: 'password', message: passwordValidation.errors[0] })
    }

    if (validationErrors.length > 0) {
      rateLimiter.recordAttempt(clientIP) // Record failed attempt

      const error = SecureErrorHandler.validationError(
        `Registration validation failed: ${validationErrors.map(e => e.message).join(', ')}`,
        {
          ip: clientIP,
          validationErrors,
        }
      )

      return ErrorUtils.createErrorResponse(error)
    }

    // Use sanitized values
    const name = nameValidation.sanitizedValue
    const email = emailValidation.sanitizedValue
    const password = passwordValidation.sanitizedValue

    // Additional security sanitization
    const sanitizedName = sanitizeForSecurity(name)
    const sanitizedEmail = sanitizeForSecurity(email)

    // Check if user already exists
    if (UserService.emailExists(email)) {
      rateLimiter.recordAttempt(clientIP) // Record failed attempt

      const error = SecureErrorHandler.validationError(
        `Registration attempt with existing email: ${email}`,
        {
          ip: clientIP,
          email: email,
          action: 'registration_duplicate_email',
        }
      )

      return ErrorUtils.createErrorResponse(error)
    }

    // Create new user
    const newUser = UserService.createUser({
      name,
      email,
      password, // In production, hash this with bcrypt
    })

    // Successful registration - don't record as failed attempt
    // Return success response (don't include password)
    return NextResponse.json(
      {
        message: 'User registered successfully',
        user: UserService.getSafeUser(newUser)
      },
      { status: 201 }
    )

  } catch (error) {
    // Record failed attempt for server errors too
    const rateLimiter = createRegistrationRateLimiter()
    const clientIP = getClientIP(request)
    rateLimiter.recordAttempt(clientIP)

    const secureError = SecureErrorHandler.handleUnknownError(error, {
      ip: clientIP,
      action: 'registration',
      userAgent: request.headers.get('user-agent'),
    })

    return ErrorUtils.createErrorResponse(secureError)
  }
}
