/**
 * Security logging utility for authentication and security events
 * Provides structured logging with security event categorization
 */

export enum SecurityEventType {
  // Authentication Events
  LOGIN_SUCCESS = 'login_success',
  LOGIN_FAILURE = 'login_failure',
  LOGOUT = 'logout',
  SESSION_CREATED = 'session_created',
  SESSION_EXPIRED = 'session_expired',
  SESSION_INVALIDATED = 'session_invalidated',
  
  // Authorization Events
  ACCESS_GRANTED = 'access_granted',
  ACCESS_DENIED = 'access_denied',
  PERMISSION_ESCALATION = 'permission_escalation',
  
  // Security Events
  RATE_LIMIT_EXCEEDED = 'rate_limit_exceeded',
  SUSPICIOUS_ACTIVITY = 'suspicious_activity',
  BRUTE_FORCE_ATTEMPT = 'brute_force_attempt',
  ACCOUNT_LOCKOUT = 'account_lockout',
  
  // CSRF and Security Headers
  CSRF_TOKEN_MISMATCH = 'csrf_token_mismatch',
  CSRF_TOKEN_MISSING = 'csrf_token_missing',
  SECURITY_HEADER_VIOLATION = 'security_header_violation',
  
  // Session Security
  SESSION_HIJACK_ATTEMPT = 'session_hijack_attempt',
  IP_ADDRESS_CHANGE = 'ip_address_change',
  USER_AGENT_CHANGE = 'user_agent_change',
  CONCURRENT_SESSION_LIMIT = 'concurrent_session_limit',
  
  // Data Protection
  SENSITIVE_DATA_ACCESS = 'sensitive_data_access',
  DATA_EXPORT = 'data_export',
  PROFILE_MODIFICATION = 'profile_modification',
  
  // System Events
  SECURITY_CONFIGURATION_CHANGE = 'security_configuration_change',
  ERROR_BOUNDARY_TRIGGERED = 'error_boundary_triggered',
  MIDDLEWARE_SECURITY_CHECK = 'middleware_security_check',
}

export enum SecurityEventSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export interface SecurityEventContext {
  // User Information
  userId?: string
  email?: string
  sessionId?: string
  
  // Request Information
  ip?: string
  userAgent?: string
  method?: string
  url?: string
  referer?: string
  
  // Security Context
  riskScore?: number
  threatLevel?: string
  geoLocation?: string
  
  // Additional Context
  metadata?: Record<string, any>
  timestamp?: number
  requestId?: string
}

export interface SecurityEvent {
  id: string
  type: SecurityEventType
  severity: SecurityEventSeverity
  message: string
  context: SecurityEventContext
  timestamp: number
  environment: string
  source: string
}

/**
 * Security Logger class for structured security event logging
 */
export class SecurityLogger {
  private static instance: SecurityLogger
  private events: SecurityEvent[] = []
  private maxEvents = 1000
  private logToConsole = process.env.NODE_ENV === 'development'
  private logToFile = process.env.NODE_ENV === 'production'

  private constructor() {}

  static getInstance(): SecurityLogger {
    if (!SecurityLogger.instance) {
      SecurityLogger.instance = new SecurityLogger()
    }
    return SecurityLogger.instance
  }

  /**
   * Log a security event
   */
  logEvent(
    type: SecurityEventType,
    message: string,
    context: SecurityEventContext = {},
    severity: SecurityEventSeverity = SecurityEventSeverity.MEDIUM
  ): void {
    const event: SecurityEvent = {
      id: this.generateEventId(),
      type,
      severity,
      message,
      context: {
        ...context,
        timestamp: context.timestamp || Date.now(),
        requestId: context.requestId || this.generateRequestId(),
      },
      timestamp: Date.now(),
      environment: process.env.NODE_ENV || 'unknown',
      source: 'security-logger',
    }

    // Add to in-memory store
    this.addEvent(event)

    // Log based on environment
    if (this.logToConsole) {
      this.logToConsoleOutput(event)
    }

    if (this.logToFile) {
      this.logToFileOutput(event)
    }

    // Check for critical events that need immediate attention
    if (severity === SecurityEventSeverity.CRITICAL) {
      this.handleCriticalEvent(event)
    }
  }

  /**
   * Log authentication success
   */
  logAuthSuccess(context: SecurityEventContext): void {
    this.logEvent(
      SecurityEventType.LOGIN_SUCCESS,
      `User authentication successful: ${context.email || context.userId || 'unknown'}`,
      context,
      SecurityEventSeverity.LOW
    )
  }

  /**
   * Log authentication failure
   */
  logAuthFailure(context: SecurityEventContext, reason?: string): void {
    this.logEvent(
      SecurityEventType.LOGIN_FAILURE,
      `User authentication failed: ${reason || 'invalid credentials'} for ${context.email || 'unknown'}`,
      context,
      SecurityEventSeverity.MEDIUM
    )
  }

  /**
   * Log rate limiting events
   */
  logRateLimit(context: SecurityEventContext, limit: number, window: number): void {
    this.logEvent(
      SecurityEventType.RATE_LIMIT_EXCEEDED,
      `Rate limit exceeded: ${limit} requests in ${window}ms from ${context.ip || 'unknown'}`,
      { ...context, metadata: { limit, window } },
      SecurityEventSeverity.HIGH
    )
  }

  /**
   * Log suspicious activity
   */
  logSuspiciousActivity(context: SecurityEventContext, details: string): void {
    this.logEvent(
      SecurityEventType.SUSPICIOUS_ACTIVITY,
      `Suspicious activity detected: ${details}`,
      context,
      SecurityEventSeverity.HIGH
    )
  }

  /**
   * Log CSRF violations
   */
  logCSRFViolation(context: SecurityEventContext, violationType: 'missing' | 'mismatch'): void {
    const type = violationType === 'missing' 
      ? SecurityEventType.CSRF_TOKEN_MISSING 
      : SecurityEventType.CSRF_TOKEN_MISMATCH

    this.logEvent(
      type,
      `CSRF token ${violationType}: ${context.url || 'unknown endpoint'}`,
      context,
      SecurityEventSeverity.HIGH
    )
  }

  /**
   * Log session security events
   */
  logSessionEvent(
    eventType: SecurityEventType,
    context: SecurityEventContext,
    details?: string
  ): void {
    const severity = this.getSessionEventSeverity(eventType)
    
    this.logEvent(
      eventType,
      `Session security event: ${eventType} - ${details || 'no additional details'}`,
      context,
      severity
    )
  }

  /**
   * Get security event statistics
   */
  getStats(): {
    total: number
    bySeverity: Record<SecurityEventSeverity, number>
    byType: Record<SecurityEventType, number>
    recentEvents: number
    criticalEvents: number
  } {
    const now = Date.now()
    const oneHour = 60 * 60 * 1000

    const bySeverity = this.events.reduce((acc, event) => {
      acc[event.severity] = (acc[event.severity] || 0) + 1
      return acc
    }, {} as Record<SecurityEventSeverity, number>)

    const byType = this.events.reduce((acc, event) => {
      acc[event.type] = (acc[event.type] || 0) + 1
      return acc
    }, {} as Record<SecurityEventType, number>)

    const recentEvents = this.events.filter(
      event => now - event.timestamp < oneHour
    ).length

    const criticalEvents = this.events.filter(
      event => event.severity === SecurityEventSeverity.CRITICAL
    ).length

    return {
      total: this.events.length,
      bySeverity,
      byType,
      recentEvents,
      criticalEvents,
    }
  }

  /**
   * Get events by criteria
   */
  getEvents(criteria?: {
    type?: SecurityEventType
    severity?: SecurityEventSeverity
    userId?: string
    ip?: string
    since?: number
    limit?: number
  }): SecurityEvent[] {
    let filtered = [...this.events]

    if (criteria?.type) {
      filtered = filtered.filter(event => event.type === criteria.type)
    }

    if (criteria?.severity) {
      filtered = filtered.filter(event => event.severity === criteria.severity)
    }

    if (criteria?.userId) {
      filtered = filtered.filter(event => event.context.userId === criteria.userId)
    }

    if (criteria?.ip) {
      filtered = filtered.filter(event => event.context.ip === criteria.ip)
    }

    if (criteria?.since) {
      filtered = filtered.filter(event => event.timestamp >= criteria.since!)
    }

    // Sort by timestamp (newest first)
    filtered.sort((a, b) => b.timestamp - a.timestamp)

    if (criteria?.limit) {
      filtered = filtered.slice(0, criteria.limit)
    }

    return filtered
  }

  /**
   * Clear all events (for testing or maintenance)
   */
  clearEvents(): void {
    this.events = []
  }

  /**
   * Export events for analysis
   */
  exportEvents(format: 'json' | 'csv' = 'json'): string {
    if (format === 'csv') {
      return this.exportToCSV()
    }
    return JSON.stringify(this.events, null, 2)
  }

  // Private methods

  private addEvent(event: SecurityEvent): void {
    this.events.unshift(event) // Add to beginning for newest first
    
    // Maintain max events limit
    if (this.events.length > this.maxEvents) {
      this.events = this.events.slice(0, this.maxEvents)
    }
  }

  private generateEventId(): string {
    return `sec_${Date.now()}_${Math.random().toString(36).substring(2)}`
  }

  private generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substring(2)}`
  }

  private getSessionEventSeverity(eventType: SecurityEventType): SecurityEventSeverity {
    const highSeverityEvents = [
      SecurityEventType.SESSION_HIJACK_ATTEMPT,
      SecurityEventType.SUSPICIOUS_ACTIVITY,
      SecurityEventType.BRUTE_FORCE_ATTEMPT,
    ]

    const criticalSeverityEvents = [
      SecurityEventType.ACCOUNT_LOCKOUT,
      SecurityEventType.PERMISSION_ESCALATION,
    ]

    if (criticalSeverityEvents.includes(eventType)) {
      return SecurityEventSeverity.CRITICAL
    }

    if (highSeverityEvents.includes(eventType)) {
      return SecurityEventSeverity.HIGH
    }

    return SecurityEventSeverity.MEDIUM
  }

  private logToConsoleOutput(event: SecurityEvent): void {
    const emoji = this.getSeverityEmoji(event.severity)
    const color = this.getSeverityColor(event.severity)
    
    console.log(
      `${emoji} [${event.severity.toUpperCase()}] ${event.type}: ${event.message}`,
      {
        ...event,
        context: this.sanitizeContextForLogging(event.context),
      }
    )
  }

  private logToFileOutput(event: SecurityEvent): void {
    // In a real application, this would write to a log file or send to a logging service
    // For now, we'll use console.log with a structured format
    const logEntry = {
      timestamp: new Date(event.timestamp).toISOString(),
      level: event.severity,
      type: event.type,
      message: event.message,
      context: this.sanitizeContextForLogging(event.context),
      environment: event.environment,
    }

    console.log(JSON.stringify(logEntry))
  }

  private handleCriticalEvent(event: SecurityEvent): void {
    // In a real application, this would:
    // - Send alerts to security team
    // - Trigger automated responses
    // - Log to security incident management system
    
    console.error('🚨 CRITICAL SECURITY EVENT:', {
      id: event.id,
      type: event.type,
      message: event.message,
      timestamp: new Date(event.timestamp).toISOString(),
    })
  }

  private sanitizeContextForLogging(context: SecurityEventContext): SecurityEventContext {
    // Remove sensitive information from logs
    const sanitized = { ...context }
    
    // Remove or mask sensitive fields
    if (sanitized.metadata) {
      const { password, token, secret, ...safeMeta } = sanitized.metadata
      sanitized.metadata = safeMeta
    }

    return sanitized
  }

  private getSeverityEmoji(severity: SecurityEventSeverity): string {
    switch (severity) {
      case SecurityEventSeverity.LOW:
        return '🔵'
      case SecurityEventSeverity.MEDIUM:
        return '🟡'
      case SecurityEventSeverity.HIGH:
        return '🟠'
      case SecurityEventSeverity.CRITICAL:
        return '🔴'
      default:
        return '⚪'
    }
  }

  private getSeverityColor(severity: SecurityEventSeverity): string {
    switch (severity) {
      case SecurityEventSeverity.LOW:
        return 'blue'
      case SecurityEventSeverity.MEDIUM:
        return 'yellow'
      case SecurityEventSeverity.HIGH:
        return 'orange'
      case SecurityEventSeverity.CRITICAL:
        return 'red'
      default:
        return 'gray'
    }
  }

  private exportToCSV(): string {
    const headers = [
      'timestamp',
      'id',
      'type',
      'severity',
      'message',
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
      event.severity,
      event.message,
      event.context.userId || '',
      event.context.email || '',
      event.context.ip || '',
      event.context.userAgent || '',
      event.context.url || '',
      event.environment,
    ])

    return [headers, ...rows].map(row => row.join(',')).join('\n')
  }
}

// Export singleton instance
export const securityLogger = SecurityLogger.getInstance()

// Convenience functions
export const logAuthSuccess = (context: SecurityEventContext) => 
  securityLogger.logAuthSuccess(context)

export const logAuthFailure = (context: SecurityEventContext, reason?: string) => 
  securityLogger.logAuthFailure(context, reason)

export const logRateLimit = (context: SecurityEventContext, limit: number, window: number) => 
  securityLogger.logRateLimit(context, limit, window)

export const logSuspiciousActivity = (context: SecurityEventContext, details: string) => 
  securityLogger.logSuspiciousActivity(context, details)

export const logCSRFViolation = (context: SecurityEventContext, type: 'missing' | 'mismatch') => 
  securityLogger.logCSRFViolation(context, type)

export const logSessionEvent = (
  type: SecurityEventType,
  context: SecurityEventContext,
  details?: string
) => securityLogger.logSessionEvent(type, context, details)
