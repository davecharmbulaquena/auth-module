/**
 * Session security utilities for enhanced session management
 */

import { NextRequest } from 'next/server'
import { auth } from '@/lib/auth-simple'

/**
 * Session security configuration
 */
export const SESSION_CONFIG = {
  maxInactivityTime: 24 * 60 * 60 * 1000, // 24 hours in milliseconds
  sessionRotationInterval: 60 * 60 * 1000, // 1 hour in milliseconds
  maxConcurrentSessions: 5,
  suspiciousActivityThreshold: 10,
  ipChangeThreshold: 3,
} as const

/**
 * Session metadata interface
 */
export interface SessionMetadata {
  sessionId: string
  userId: string
  ipAddress: string
  userAgent: string
  createdAt: number
  lastActivity: number
  loginCount: number
  ipHistory: string[]
  deviceFingerprint?: string
  isActive: boolean
  riskScore: number
}

/**
 * Session activity tracking
 */
export interface SessionActivity {
  sessionId: string
  action: string
  timestamp: number
  ipAddress: string
  userAgent: string
  success: boolean
  riskFactors: string[]
}

/**
 * In-memory session store (in production, use Redis or database)
 */
class SessionStore {
  private sessions = new Map<string, SessionMetadata>()
  private activities = new Map<string, SessionActivity[]>()
  
  /**
   * Create a new session
   */
  createSession(
    sessionId: string,
    userId: string,
    ipAddress: string,
    userAgent: string
  ): SessionMetadata {
    const now = Date.now()
    
    const session: SessionMetadata = {
      sessionId,
      userId,
      ipAddress,
      userAgent,
      createdAt: now,
      lastActivity: now,
      loginCount: 1,
      ipHistory: [ipAddress],
      isActive: true,
      riskScore: 0,
    }
    
    this.sessions.set(sessionId, session)
    this.activities.set(sessionId, [])
    
    return session
  }
  
  /**
   * Get session by ID
   */
  getSession(sessionId: string): SessionMetadata | null {
    return this.sessions.get(sessionId) || null
  }
  
  /**
   * Update session activity
   */
  updateActivity(
    sessionId: string,
    ipAddress: string,
    userAgent: string
  ): SessionMetadata | null {
    const session = this.sessions.get(sessionId)
    if (!session) return null
    
    const now = Date.now()
    
    // Update last activity
    session.lastActivity = now
    
    // Track IP changes
    if (ipAddress !== session.ipAddress) {
      session.ipHistory.push(ipAddress)
      session.ipAddress = ipAddress
      session.riskScore += 2 // Increase risk score for IP changes
    }
    
    // Track user agent changes
    if (userAgent !== session.userAgent) {
      session.riskScore += 3 // Higher risk for user agent changes
    }
    
    this.sessions.set(sessionId, session)
    return session
  }
  
  /**
   * Record session activity
   */
  recordActivity(activity: SessionActivity): void {
    const activities = this.activities.get(activity.sessionId) || []
    activities.push(activity)
    
    // Keep only last 100 activities per session
    if (activities.length > 100) {
      activities.splice(0, activities.length - 100)
    }
    
    this.activities.set(activity.sessionId, activities)
  }
  
  /**
   * Get sessions for a user
   */
  getUserSessions(userId: string): SessionMetadata[] {
    return Array.from(this.sessions.values()).filter(
      session => session.userId === userId && session.isActive
    )
  }
  
  /**
   * Invalidate session
   */
  invalidateSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId)
    if (session) {
      session.isActive = false
      this.sessions.set(sessionId, session)
      return true
    }
    return false
  }
  
  /**
   * Clean up expired sessions
   */
  cleanupExpiredSessions(): number {
    const now = Date.now()
    let cleaned = 0
    
    for (const [sessionId, session] of this.sessions.entries()) {
      if (now - session.lastActivity > SESSION_CONFIG.maxInactivityTime) {
        session.isActive = false
        this.sessions.set(sessionId, session)
        cleaned++
      }
    }
    
    return cleaned
  }
  
  /**
   * Get session statistics
   */
  getStats(): {
    totalSessions: number
    activeSessions: number
    expiredSessions: number
  } {
    const sessions = Array.from(this.sessions.values())
    const now = Date.now()
    
    return {
      totalSessions: sessions.length,
      activeSessions: sessions.filter(s => s.isActive).length,
      expiredSessions: sessions.filter(
        s => now - s.lastActivity > SESSION_CONFIG.maxInactivityTime
      ).length,
    }
  }
}

// Global session store instance
export const sessionStore = new SessionStore()

/**
 * Session security validator
 */
export class SessionSecurity {
  /**
   * Validate session security
   */
  static async validateSession(
    sessionId: string,
    request: NextRequest
  ): Promise<{
    valid: boolean
    session?: SessionMetadata
    riskFactors: string[]
    action?: 'allow' | 'challenge' | 'deny'
  }> {
    const riskFactors: string[] = []
    
    // Get session from store
    const session = sessionStore.getSession(sessionId)
    if (!session) {
      return {
        valid: false,
        riskFactors: ['session_not_found'],
        action: 'deny',
      }
    }
    
    // Check if session is active
    if (!session.isActive) {
      return {
        valid: false,
        session,
        riskFactors: ['session_inactive'],
        action: 'deny',
      }
    }
    
    // Check session expiration
    const now = Date.now()
    if (now - session.lastActivity > SESSION_CONFIG.maxInactivityTime) {
      sessionStore.invalidateSession(sessionId)
      return {
        valid: false,
        session,
        riskFactors: ['session_expired'],
        action: 'deny',
      }
    }
    
    // Extract request metadata
    const ipAddress = this.extractIPAddress(request)
    const userAgent = request.headers.get('user-agent') || ''
    
    // Check for IP address changes
    if (ipAddress !== session.ipAddress) {
      riskFactors.push('ip_address_changed')
      
      // Count recent IP changes
      const recentIPs = session.ipHistory.slice(-SESSION_CONFIG.ipChangeThreshold)
      if (recentIPs.length >= SESSION_CONFIG.ipChangeThreshold) {
        riskFactors.push('multiple_ip_changes')
      }
    }
    
    // Check for user agent changes
    if (userAgent !== session.userAgent) {
      riskFactors.push('user_agent_changed')
    }
    
    // Check for suspicious timing patterns
    const timeSinceLastActivity = now - session.lastActivity
    if (timeSinceLastActivity < 1000) { // Less than 1 second
      riskFactors.push('rapid_requests')
    }
    
    // Update session activity
    sessionStore.updateActivity(sessionId, ipAddress, userAgent)
    
    // Record activity
    sessionStore.recordActivity({
      sessionId,
      action: 'session_validation',
      timestamp: now,
      ipAddress,
      userAgent,
      success: true,
      riskFactors,
    })
    
    // Determine action based on risk factors
    let action: 'allow' | 'challenge' | 'deny' = 'allow'
    
    if (riskFactors.length >= 3) {
      action = 'deny'
    } else if (riskFactors.length >= 1) {
      action = 'challenge'
    }
    
    return {
      valid: action !== 'deny',
      session,
      riskFactors,
      action,
    }
  }
  
  /**
   * Create a new secure session
   */
  static createSecureSession(
    userId: string,
    request: NextRequest
  ): SessionMetadata {
    const sessionId = crypto.randomUUID()
    const ipAddress = this.extractIPAddress(request)
    const userAgent = request.headers.get('user-agent') || ''
    
    // Check for concurrent sessions
    const userSessions = sessionStore.getUserSessions(userId)
    if (userSessions.length >= SESSION_CONFIG.maxConcurrentSessions) {
      // Invalidate oldest session
      const oldestSession = userSessions.sort((a, b) => a.lastActivity - b.lastActivity)[0]
      sessionStore.invalidateSession(oldestSession.sessionId)
    }
    
    return sessionStore.createSession(sessionId, userId, ipAddress, userAgent)
  }
  
  /**
   * Invalidate all sessions for a user
   */
  static invalidateAllUserSessions(userId: string): number {
    const userSessions = sessionStore.getUserSessions(userId)
    let invalidated = 0
    
    for (const session of userSessions) {
      if (sessionStore.invalidateSession(session.sessionId)) {
        invalidated++
      }
    }
    
    return invalidated
  }
  
  /**
   * Extract IP address from request
   */
  private static extractIPAddress(request: NextRequest): string {
    // Check various headers for the real IP
    const forwardedFor = request.headers.get('x-forwarded-for')
    if (forwardedFor) {
      return forwardedFor.split(',')[0].trim()
    }
    
    const realIP = request.headers.get('x-real-ip')
    if (realIP) {
      return realIP
    }
    
    const cfConnectingIP = request.headers.get('cf-connecting-ip')
    if (cfConnectingIP) {
      return cfConnectingIP
    }
    
    // Fallback to unknown if no IP headers are present
    return 'unknown'
  }
  
  /**
   * Generate device fingerprint
   */
  static generateDeviceFingerprint(request: NextRequest): string {
    const userAgent = request.headers.get('user-agent') || ''
    const acceptLanguage = request.headers.get('accept-language') || ''
    const acceptEncoding = request.headers.get('accept-encoding') || ''
    
    // Create a simple fingerprint (in production, use more sophisticated methods)
    const fingerprint = `${userAgent}|${acceptLanguage}|${acceptEncoding}`
    
    // Hash the fingerprint
    return Buffer.from(fingerprint).toString('base64').substring(0, 32)
  }
}

/**
 * Session cleanup service
 */
export class SessionCleanupService {
  private static interval: NodeJS.Timeout | null = null
  
  /**
   * Start automatic session cleanup
   */
  static start(intervalMs: number = 60 * 60 * 1000): void { // Default: 1 hour
    if (this.interval) {
      clearInterval(this.interval)
    }
    
    this.interval = setInterval(() => {
      const cleaned = sessionStore.cleanupExpiredSessions()
      if (cleaned > 0) {
        console.log(`Cleaned up ${cleaned} expired sessions`)
      }
    }, intervalMs)
  }
  
  /**
   * Stop automatic session cleanup
   */
  static stop(): void {
    if (this.interval) {
      clearInterval(this.interval)
      this.interval = null
    }
  }
  
  /**
   * Manual cleanup
   */
  static cleanup(): number {
    return sessionStore.cleanupExpiredSessions()
  }
}

/**
 * Session monitoring utilities
 */
export const SessionMonitoring = {
  /**
   * Get session statistics
   */
  getStats() {
    return sessionStore.getStats()
  },
  
  /**
   * Get active sessions for a user
   */
  getUserSessions(userId: string) {
    return sessionStore.getUserSessions(userId)
  },
  
  /**
   * Check for suspicious activity
   */
  checkSuspiciousActivity(userId: string): {
    suspicious: boolean
    reasons: string[]
  } {
    const sessions = sessionStore.getUserSessions(userId)
    const reasons: string[] = []
    
    // Check for too many concurrent sessions
    if (sessions.length > SESSION_CONFIG.maxConcurrentSessions) {
      reasons.push('too_many_concurrent_sessions')
    }
    
    // Check for high risk scores
    const highRiskSessions = sessions.filter(s => s.riskScore > 10)
    if (highRiskSessions.length > 0) {
      reasons.push('high_risk_sessions')
    }
    
    // Check for rapid IP changes
    const recentSessions = sessions.filter(
      s => Date.now() - s.createdAt < 60 * 60 * 1000 // Last hour
    )
    const uniqueIPs = new Set(recentSessions.map(s => s.ipAddress))
    if (uniqueIPs.size > 3) {
      reasons.push('rapid_ip_changes')
    }
    
    return {
      suspicious: reasons.length > 0,
      reasons,
    }
  },
}
