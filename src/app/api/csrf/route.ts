/**
 * CSRF token API endpoint
 * Provides CSRF tokens for client-side use
 */

import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth-simple'
import { 
  generateCSRFToken, 
  createCSRFCookieOptions,
  CSRFProtection 
} from '@/lib/utils/csrf-protection'
import { SecureErrorHandler, ErrorUtils } from '@/lib/utils/error-handler'

/**
 * GET /api/csrf
 * Generate and return a CSRF token
 */
export async function GET(request: NextRequest) {
  try {
    // Get the current session
    const session = await auth()
    
    if (!session?.user?.id) {
      const error = SecureErrorHandler.authenticationError(
        'CSRF token requested without valid session',
        {
          ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
          userAgent: request.headers.get('user-agent'),
        }
      )
      return ErrorUtils.createErrorResponse(error)
    }

    // Generate CSRF token for the session
    const token = CSRFProtection.generateTokenForSession(session.user.id)
    
    // Create response with CSRF token
    const response = NextResponse.json({
      csrfToken: token,
      expires: Date.now() + (60 * 60 * 1000), // 1 hour
    })

    // Set CSRF token in cookie
    const cookieOptions = createCSRFCookieOptions()
    response.cookies.set(cookieOptions.name, token, cookieOptions.options)

    // Add security headers
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate')
    response.headers.set('Pragma', 'no-cache')
    response.headers.set('Expires', '0')

    return response
  } catch (error) {
    const secureError = SecureErrorHandler.handleUnknownError(error, {
      ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
      userAgent: request.headers.get('user-agent'),
      action: 'csrf_token_generation',
    })
    
    return ErrorUtils.createErrorResponse(secureError)
  }
}

/**
 * POST /api/csrf/validate
 * Validate a CSRF token
 */
export async function POST(request: NextRequest) {
  try {
    // Get the current session
    const session = await auth()
    
    if (!session?.user?.id) {
      const error = SecureErrorHandler.authenticationError(
        'CSRF validation requested without valid session',
        {
          ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
          userAgent: request.headers.get('user-agent'),
        }
      )
      return ErrorUtils.createErrorResponse(error)
    }

    // Parse request body
    const body = await request.json()
    const { token } = body

    if (!token) {
      const error = SecureErrorHandler.validationError(
        'CSRF validation requested without token',
        {
          ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
          sessionId: session.user.id,
        }
      )
      return ErrorUtils.createErrorResponse(error)
    }

    // Validate CSRF token
    const validation = CSRFProtection.validateTokenForSession(
      session.user.id,
      token
    )

    if (!validation.valid) {
      const error = SecureErrorHandler.authorizationError(
        `CSRF validation failed: ${validation.reason}`,
        {
          ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
          sessionId: session.user.id,
          reason: validation.reason,
        }
      )
      return ErrorUtils.createErrorResponse(error)
    }

    return NextResponse.json({
      valid: true,
      message: 'CSRF token is valid',
    })
  } catch (error) {
    const secureError = SecureErrorHandler.handleUnknownError(error, {
      ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
      userAgent: request.headers.get('user-agent'),
      action: 'csrf_token_validation',
    })
    
    return ErrorUtils.createErrorResponse(secureError)
  }
}

/**
 * DELETE /api/csrf
 * Clear CSRF token (logout helper)
 */
export async function DELETE(request: NextRequest) {
  try {
    // Get the current session
    const session = await auth()
    
    if (session?.user?.id) {
      // Clear CSRF token for the session
      CSRFProtection.validateTokenForSession(
        session.user.id,
        'dummy' // This will clear the token
      )
    }

    // Create response
    const response = NextResponse.json({
      message: 'CSRF token cleared',
    })

    // Clear CSRF cookie
    const cookieOptions = createCSRFCookieOptions()
    response.cookies.set(cookieOptions.name, '', {
      ...cookieOptions.options,
      maxAge: 0,
    })

    return response
  } catch (error) {
    const secureError = SecureErrorHandler.handleUnknownError(error, {
      ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
      userAgent: request.headers.get('user-agent'),
      action: 'csrf_token_clear',
    })
    
    return ErrorUtils.createErrorResponse(secureError)
  }
}
