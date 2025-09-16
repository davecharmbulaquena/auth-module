/**
 * Session management API endpoint
 * Provides session monitoring and management capabilities
 */

import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth-simple'
import { 
  SessionSecurity, 
  SessionMonitoring,
  sessionStore 
} from '@/lib/utils/session-security'
import { SecureErrorHandler, ErrorUtils } from '@/lib/utils/error-handler'

/**
 * GET /api/session/manage
 * Get current user's active sessions
 */
export async function GET(request: NextRequest) {
  try {
    // Get the current session
    const session = await auth()
    
    if (!session?.user?.id) {
      const error = SecureErrorHandler.authenticationError(
        'Session management requested without valid session',
        {
          ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
          userAgent: request.headers.get('user-agent'),
        }
      )
      return ErrorUtils.createErrorResponse(error)
    }

    // Get user's active sessions
    const userSessions = SessionMonitoring.getUserSessions(session.user.id)
    
    // Check for suspicious activity
    const suspiciousActivity = SessionMonitoring.checkSuspiciousActivity(session.user.id)
    
    // Get session statistics
    const stats = SessionMonitoring.getStats()

    // Sanitize session data for client
    const sanitizedSessions = userSessions.map(s => ({
      sessionId: s.sessionId,
      ipAddress: s.ipAddress,
      userAgent: s.userAgent,
      createdAt: s.createdAt,
      lastActivity: s.lastActivity,
      riskScore: s.riskScore,
      isActive: s.isActive,
      isCurrent: s.sessionId === session.user.id,
    }))

    return NextResponse.json({
      sessions: sanitizedSessions,
      suspiciousActivity,
      stats: {
        activeSessions: stats.activeSessions,
        totalSessions: userSessions.length,
      },
      currentSessionId: session.user.id,
    })
  } catch (error) {
    const secureError = SecureErrorHandler.handleUnknownError(error, {
      ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
      userAgent: request.headers.get('user-agent'),
      action: 'session_management_get',
    })
    
    return ErrorUtils.createErrorResponse(secureError)
  }
}

/**
 * DELETE /api/session/manage
 * Invalidate specific sessions or all sessions
 */
export async function DELETE(request: NextRequest) {
  try {
    // Get the current session
    const session = await auth()
    
    if (!session?.user?.id) {
      const error = SecureErrorHandler.authenticationError(
        'Session invalidation requested without valid session',
        {
          ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
          userAgent: request.headers.get('user-agent'),
        }
      )
      return ErrorUtils.createErrorResponse(error)
    }

    // Parse request body
    const body = await request.json()
    const { sessionId, invalidateAll } = body

    let invalidatedCount = 0

    if (invalidateAll) {
      // Invalidate all sessions for the user
      invalidatedCount = SessionSecurity.invalidateAllUserSessions(session.user.id)
    } else if (sessionId) {
      // Invalidate specific session
      const userSessions = SessionMonitoring.getUserSessions(session.user.id)
      const targetSession = userSessions.find(s => s.sessionId === sessionId)
      
      if (!targetSession) {
        const error = SecureErrorHandler.validationError(
          `Session not found for invalidation: ${sessionId}`,
          {
            ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
            userId: session.user.id,
            targetSessionId: sessionId,
          }
        )
        return ErrorUtils.createErrorResponse(error)
      }

      if (sessionStore.invalidateSession(sessionId)) {
        invalidatedCount = 1
      }
    } else {
      const error = SecureErrorHandler.validationError(
        'Session invalidation requested without sessionId or invalidateAll flag',
        {
          ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
          userId: session.user.id,
        }
      )
      return ErrorUtils.createErrorResponse(error)
    }

    return NextResponse.json({
      message: `Successfully invalidated ${invalidatedCount} session(s)`,
      invalidatedCount,
    })
  } catch (error) {
    const secureError = SecureErrorHandler.handleUnknownError(error, {
      ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
      userAgent: request.headers.get('user-agent'),
      action: 'session_invalidation',
    })
    
    return ErrorUtils.createErrorResponse(secureError)
  }
}

/**
 * POST /api/session/manage/validate
 * Validate current session security
 */
export async function POST(request: NextRequest) {
  try {
    // Get the current session
    const session = await auth()
    
    if (!session?.user?.id) {
      const error = SecureErrorHandler.authenticationError(
        'Session validation requested without valid session',
        {
          ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
          userAgent: request.headers.get('user-agent'),
        }
      )
      return ErrorUtils.createErrorResponse(error)
    }

    // Validate current session
    const validation = await SessionSecurity.validateSession(
      session.user.id,
      request
    )

    // Check for suspicious activity
    const suspiciousActivity = SessionMonitoring.checkSuspiciousActivity(session.user.id)

    return NextResponse.json({
      valid: validation.valid,
      action: validation.action,
      riskFactors: validation.riskFactors,
      suspiciousActivity,
      recommendations: generateSecurityRecommendations(validation, suspiciousActivity),
    })
  } catch (error) {
    const secureError = SecureErrorHandler.handleUnknownError(error, {
      ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
      userAgent: request.headers.get('user-agent'),
      action: 'session_validation',
    })
    
    return ErrorUtils.createErrorResponse(secureError)
  }
}

/**
 * Generate security recommendations based on session validation
 */
function generateSecurityRecommendations(
  validation: any,
  suspiciousActivity: any
): string[] {
  const recommendations: string[] = []

  if (validation.riskFactors.includes('ip_address_changed')) {
    recommendations.push('Your IP address has changed. If you recently moved or changed networks, this is normal.')
  }

  if (validation.riskFactors.includes('user_agent_changed')) {
    recommendations.push('Your browser or device appears to have changed. Please verify this is expected.')
  }

  if (validation.riskFactors.includes('multiple_ip_changes')) {
    recommendations.push('Multiple IP address changes detected. Consider reviewing your active sessions.')
  }

  if (suspiciousActivity.suspicious) {
    if (suspiciousActivity.reasons.includes('too_many_concurrent_sessions')) {
      recommendations.push('You have many active sessions. Consider signing out of unused devices.')
    }
    
    if (suspiciousActivity.reasons.includes('high_risk_sessions')) {
      recommendations.push('Some of your sessions have high risk scores. Review your active sessions.')
    }
    
    if (suspiciousActivity.reasons.includes('rapid_ip_changes')) {
      recommendations.push('Rapid IP address changes detected. Ensure your account is secure.')
    }
  }

  if (recommendations.length === 0) {
    recommendations.push('Your session appears secure. No immediate action required.')
  }

  return recommendations
}
