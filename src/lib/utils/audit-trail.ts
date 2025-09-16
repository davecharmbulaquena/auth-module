/**
 * Audit trail system for tracking user actions and system events
 * Provides comprehensive logging for compliance and security monitoring
 */

export enum AuditEventType {
  // User Authentication
  USER_LOGIN = 'user_login',
  USER_LOGOUT = 'user_logout',
  USER_REGISTRATION = 'user_registration',
  PASSWORD_CHANGE = 'password_change',
  PASSWORD_RESET_REQUEST = 'password_reset_request',
  PASSWORD_RESET_COMPLETE = 'password_reset_complete',
  
  // Session Management
  SESSION_START = 'session_start',
  SESSION_END = 'session_end',
  SESSION_TIMEOUT = 'session_timeout',
  SESSION_INVALIDATED = 'session_invalidated',
  
  // Profile Management
  PROFILE_VIEW = 'profile_view',
  PROFILE_UPDATE = 'profile_update',
  EMAIL_CHANGE = 'email_change',
  
  // Security Events
  FAILED_LOGIN_ATTEMPT = 'failed_login_attempt',
  ACCOUNT_LOCKED = 'account_locked',
  ACCOUNT_UNLOCKED = 'account_unlocked',
  SUSPICIOUS_ACTIVITY_DETECTED = 'suspicious_activity_detected',
  
  // System Events
  SYSTEM_ERROR = 'system_error',
  SECURITY_POLICY_VIOLATION = 'security_policy_violation',
  DATA_ACCESS = 'data_access',
  CONFIGURATION_CHANGE = 'configuration_change',
}

export enum AuditEventStatus {
  SUCCESS = 'success',
  FAILURE = 'failure',
  WARNING = 'warning',
  INFO = 'info',
}

export interface AuditEventData {
  // Core event information
  id: string
  type: AuditEventType
  status: AuditEventStatus
  timestamp: number
  
  // User context
  userId?: string
  email?: string
  sessionId?: string
  
  // Request context
  ip: string
  userAgent: string
  method?: string
  url?: string
  referer?: string
  
  // Event details
  description: string
  details?: Record<string, any>
  
  // Security context
  riskScore?: number
  geoLocation?: string
  
  // System context
  environment: string
  version?: string
  requestId?: string
}

/**
 * Audit Trail Manager
 */
export class AuditTrail {
  private static instance: AuditTrail
  private events: AuditEventData[] = []
  private maxEvents = 5000
  private retentionDays = 90

  private constructor() {
    // Clean up old events periodically
    this.startCleanupTimer()
  }

  static getInstance(): AuditTrail {
    if (!AuditTrail.instance) {
      AuditTrail.instance = new AuditTrail()
    }
    return AuditTrail.instance
  }

  /**
   * Log an audit event
   */
  logEvent(
    type: AuditEventType,
    description: string,
    context: Partial<AuditEventData> = {},
    status: AuditEventStatus = AuditEventStatus.INFO
  ): string {
    const eventId = this.generateEventId()
    
    const event: AuditEventData = {
      id: eventId,
      type,
      status,
      timestamp: Date.now(),
      description,
      ip: context.ip || 'unknown',
      userAgent: context.userAgent || 'unknown',
      environment: process.env.NODE_ENV || 'unknown',
      ...context,
    }

    this.addEvent(event)
    this.persistEvent(event)

    return eventId
  }

  /**
   * Log user authentication events
   */
  logUserAuth(
    type: AuditEventType.USER_LOGIN | AuditEventType.USER_LOGOUT | AuditEventType.FAILED_LOGIN_ATTEMPT,
    userId: string,
    email: string,
    context: Partial<AuditEventData>,
    success: boolean = true
  ): string {
    const status = success ? AuditEventStatus.SUCCESS : AuditEventStatus.FAILURE
    const action = type === AuditEventType.USER_LOGIN ? 'login' : 
                   type === AuditEventType.USER_LOGOUT ? 'logout' : 'failed login'
    
    return this.logEvent(
      type,
      `User ${action}: ${email}`,
      {
        ...context,
        userId,
        email,
      },
      status
    )
  }

  /**
   * Log session events
   */
  logSessionEvent(
    type: AuditEventType,
    sessionId: string,
    userId: string,
    context: Partial<AuditEventData>,
    details?: Record<string, any>
  ): string {
    return this.logEvent(
      type,
      `Session event: ${type} for user ${userId}`,
      {
        ...context,
        sessionId,
        userId,
        details,
      }
    )
  }

  /**
   * Log security events
   */
  logSecurityEvent(
    type: AuditEventType,
    description: string,
    context: Partial<AuditEventData>,
    riskScore?: number
  ): string {
    return this.logEvent(
      type,
      description,
      {
        ...context,
        riskScore,
      },
      AuditEventStatus.WARNING
    )
  }

  /**
   * Log profile changes
   */
  logProfileChange(
    userId: string,
    email: string,
    changes: Record<string, { from: any; to: any }>,
    context: Partial<AuditEventData>
  ): string {
    const changeDescription = Object.keys(changes).join(', ')
    
    return this.logEvent(
      AuditEventType.PROFILE_UPDATE,
      `Profile updated for ${email}: ${changeDescription}`,
      {
        ...context,
        userId,
        email,
        details: { changes },
      },
      AuditEventStatus.SUCCESS
    )
  }

  /**
   * Get audit events by criteria
   */
  getEvents(criteria?: {
    type?: AuditEventType
    status?: AuditEventStatus
    userId?: string
    email?: string
    ip?: string
    since?: number
    until?: number
    limit?: number
  }): AuditEventData[] {
    let filtered = [...this.events]

    if (criteria?.type) {
      filtered = filtered.filter(event => event.type === criteria.type)
    }

    if (criteria?.status) {
      filtered = filtered.filter(event => event.status === criteria.status)
    }

    if (criteria?.userId) {
      filtered = filtered.filter(event => event.userId === criteria.userId)
    }

    if (criteria?.email) {
      filtered = filtered.filter(event => event.email === criteria.email)
    }

    if (criteria?.ip) {
      filtered = filtered.filter(event => event.ip === criteria.ip)
    }

    if (criteria?.since) {
      filtered = filtered.filter(event => event.timestamp >= criteria.since!)
    }

    if (criteria?.until) {
      filtered = filtered.filter(event => event.timestamp <= criteria.until!)
    }

    // Sort by timestamp (newest first)
    filtered.sort((a, b) => b.timestamp - a.timestamp)

    if (criteria?.limit) {
      filtered = filtered.slice(0, criteria.limit)
    }

    return filtered
  }

  /**
   * Get audit statistics
   */
  getStatistics(): {
    totalEvents: number
    eventsByType: Record<AuditEventType, number>
    eventsByStatus: Record<AuditEventStatus, number>
    recentActivity: number
    uniqueUsers: number
    uniqueIPs: number
  } {
    const now = Date.now()
    const oneHour = 60 * 60 * 1000

    const eventsByType = this.events.reduce((acc, event) => {
      acc[event.type] = (acc[event.type] || 0) + 1
      return acc
    }, {} as Record<AuditEventType, number>)

    const eventsByStatus = this.events.reduce((acc, event) => {
      acc[event.status] = (acc[event.status] || 0) + 1
      return acc
    }, {} as Record<AuditEventStatus, number>)

    const recentActivity = this.events.filter(
      event => now - event.timestamp < oneHour
    ).length

    const uniqueUsers = new Set(
      this.events.filter(event => event.userId).map(event => event.userId)
    ).size

    const uniqueIPs = new Set(
      this.events.map(event => event.ip)
    ).size

    return {
      totalEvents: this.events.length,
      eventsByType,
      eventsByStatus,
      recentActivity,
      uniqueUsers,
      uniqueIPs,
    }
  }

  /**
   * Generate compliance report
   */
  generateComplianceReport(
    startDate: Date,
    endDate: Date,
    userId?: string
  ): {
    period: { start: string; end: string }
    summary: {
      totalEvents: number
      successfulLogins: number
      failedLogins: number
      profileChanges: number
      securityEvents: number
    }
    events: AuditEventData[]
  } {
    const events = this.getEvents({
      userId,
      since: startDate.getTime(),
      until: endDate.getTime(),
    })

    const summary = {
      totalEvents: events.length,
      successfulLogins: events.filter(e => 
        e.type === AuditEventType.USER_LOGIN && e.status === AuditEventStatus.SUCCESS
      ).length,
      failedLogins: events.filter(e => 
        e.type === AuditEventType.FAILED_LOGIN_ATTEMPT
      ).length,
      profileChanges: events.filter(e => 
        e.type === AuditEventType.PROFILE_UPDATE
      ).length,
      securityEvents: events.filter(e => 
        e.status === AuditEventStatus.WARNING || 
        e.type === AuditEventType.SUSPICIOUS_ACTIVITY_DETECTED
      ).length,
    }

    return {
      period: {
        start: startDate.toISOString(),
        end: endDate.toISOString(),
      },
      summary,
      events,
    }
  }

  /**
   * Export audit trail
   */
  exportAuditTrail(format: 'json' | 'csv' = 'json'): string {
    if (format === 'csv') {
      return this.exportToCSV()
    }
    return JSON.stringify(this.events, null, 2)
  }

  /**
   * Clear audit trail (for testing only)
   */
  clearAuditTrail(): void {
    if (process.env.NODE_ENV === 'test') {
      this.events = []
    }
  }

  // Private methods

  private addEvent(event: AuditEventData): void {
    this.events.unshift(event) // Add to beginning for newest first
    
    // Maintain max events limit
    if (this.events.length > this.maxEvents) {
      this.events = this.events.slice(0, this.maxEvents)
    }
  }

  private persistEvent(event: AuditEventData): void {
    // In a real application, this would:
    // - Write to a database
    // - Send to a logging service (e.g., CloudWatch, Splunk)
    // - Write to audit log files
    
    if (process.env.NODE_ENV === 'development') {
      console.log('📋 AUDIT:', {
        type: event.type,
        status: event.status,
        description: event.description,
        user: event.email || event.userId,
        timestamp: new Date(event.timestamp).toISOString(),
      })
    }
  }

  private generateEventId(): string {
    return `audit_${Date.now()}_${Math.random().toString(36).substring(2)}`
  }

  private startCleanupTimer(): void {
    // Clean up old events every hour
    setInterval(() => {
      this.cleanupOldEvents()
    }, 60 * 60 * 1000)
  }

  private cleanupOldEvents(): void {
    const cutoffTime = Date.now() - (this.retentionDays * 24 * 60 * 60 * 1000)
    this.events = this.events.filter(event => event.timestamp > cutoffTime)
  }

  private exportToCSV(): string {
    const headers = [
      'timestamp',
      'id',
      'type',
      'status',
      'description',
      'userId',
      'email',
      'ip',
      'userAgent',
      'url',
      'environment',
    ]

    const rows = this.events.map(event => [
      new Date(event.timestamp).toISOString(),
      event.id,
      event.type,
      event.status,
      event.description,
      event.userId || '',
      event.email || '',
      event.ip,
      event.userAgent,
      event.url || '',
      event.environment,
    ])

    return [headers, ...rows].map(row => row.join(',')).join('\n')
  }
}

// Export singleton instance
export const auditTrail = AuditTrail.getInstance()

// Convenience functions
export const logUserLogin = (userId: string, email: string, context: Partial<AuditEventData>) =>
  auditTrail.logUserAuth(AuditEventType.USER_LOGIN, userId, email, context, true)

export const logUserLogout = (userId: string, email: string, context: Partial<AuditEventData>) =>
  auditTrail.logUserAuth(AuditEventType.USER_LOGOUT, userId, email, context, true)

export const logFailedLogin = (email: string, context: Partial<AuditEventData>) =>
  auditTrail.logUserAuth(AuditEventType.FAILED_LOGIN_ATTEMPT, '', email, context, false)

export const logProfileUpdate = (
  userId: string,
  email: string,
  changes: Record<string, { from: any; to: any }>,
  context: Partial<AuditEventData>
) => auditTrail.logProfileChange(userId, email, changes, context)
