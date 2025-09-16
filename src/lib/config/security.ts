/**
 * Security configuration for the application
 */

/**
 * Environment-based security configuration
 */
export const SECURITY_CONFIG = {
  // HTTPS enforcement
  ENFORCE_HTTPS: process.env.NODE_ENV === 'production',
  
  // HSTS (HTTP Strict Transport Security) settings
  HSTS: {
    MAX_AGE: 63072000, // 2 years in seconds
    INCLUDE_SUBDOMAINS: true,
    PRELOAD: true,
  },

  // Content Security Policy settings
  CSP: {
    // Allow Google OAuth and Firebase
    SCRIPT_SRC: [
      "'self'",
      "'unsafe-eval'", // Required for Next.js
      "'unsafe-inline'", // Required for inline scripts
      'https://accounts.google.com',
      'https://apis.google.com',
      'https://www.gstatic.com',
    ],
    STYLE_SRC: [
      "'self'",
      "'unsafe-inline'", // Required for styled-components and CSS-in-JS
      'https://fonts.googleapis.com',
    ],
    FONT_SRC: [
      "'self'",
      'https://fonts.gstatic.com',
    ],
    IMG_SRC: [
      "'self'",
      'data:',
      'https:',
      'blob:',
    ],
    CONNECT_SRC: [
      "'self'",
      'https://accounts.google.com',
      'https://identitytoolkit.googleapis.com',
      'https://securetoken.googleapis.com',
      'https://www.googleapis.com',
    ],
    FRAME_SRC: [
      "'self'",
      'https://accounts.google.com',
    ],
    OBJECT_SRC: ["'none'"],
    BASE_URI: ["'self'"],
    FORM_ACTION: ["'self'"],
    FRAME_ANCESTORS: ["'none'"],
    UPGRADE_INSECURE_REQUESTS: true,
  },

  // Permissions Policy (Feature Policy) settings
  PERMISSIONS_POLICY: {
    camera: [],
    microphone: [],
    geolocation: [],
    'interest-cohort': [], // Disable FLoC
    payment: [],
    usb: [],
    bluetooth: [],
    magnetometer: [],
    accelerometer: [],
    gyroscope: [],
    'display-capture': [],
    'document-domain': [],
    'encrypted-media': [],
    fullscreen: ['self'],
    'picture-in-picture': [],
    'publickey-credentials-get': ['self'],
    'screen-wake-lock': [],
    'web-share': [],
    'xr-spatial-tracking': [],
  },

  // Cross-Origin policies
  CROSS_ORIGIN: {
    EMBEDDER_POLICY: 'credentialless',
    OPENER_POLICY: 'same-origin',
    RESOURCE_POLICY: 'same-origin',
  },

  // Rate limiting configuration
  RATE_LIMITING: {
    LOGIN: {
      MAX_ATTEMPTS: 10,
      WINDOW_MS: 60 * 1000, // 1 minute
    },
    REGISTRATION: {
      MAX_ATTEMPTS: 5,
      WINDOW_MS: 60 * 1000, // 1 minute
    },
    PASSWORD_RESET: {
      MAX_ATTEMPTS: 3,
      WINDOW_MS: 60 * 1000, // 1 minute
    },
    GENERAL: {
      MAX_ATTEMPTS: 100,
      WINDOW_MS: 15 * 60 * 1000, // 15 minutes
    },
  },

  // Request size limits
  REQUEST_LIMITS: {
    MAX_JSON_SIZE: 1024 * 1024, // 1MB
    MAX_FORM_SIZE: 10 * 1024 * 1024, // 10MB
    MAX_FILE_SIZE: 50 * 1024 * 1024, // 50MB
  },

  // Allowed origins for CORS
  ALLOWED_ORIGINS: [
    process.env.NEXTAUTH_URL || 'http://localhost:3000',
    'https://accounts.google.com',
    ...(process.env.ALLOWED_ORIGINS?.split(',') || []),
  ],

  // Security headers
  SECURITY_HEADERS: {
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'X-XSS-Protection': '1; mode=block',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Robots-Tag': 'noindex, nofollow, nosnippet, noarchive',
  },

  // Cache control for sensitive pages
  CACHE_CONTROL: {
    SENSITIVE_PAGES: 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
    API_RESPONSES: 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
    STATIC_ASSETS: 'public, max-age=31536000, immutable',
  },
} as const

/**
 * Generate Content Security Policy header value
 */
export function generateCSPHeader(): string {
  const csp = SECURITY_CONFIG.CSP
  
  const directives = [
    `default-src 'self'`,
    `script-src ${csp.SCRIPT_SRC.join(' ')}`,
    `style-src ${csp.STYLE_SRC.join(' ')}`,
    `font-src ${csp.FONT_SRC.join(' ')}`,
    `img-src ${csp.IMG_SRC.join(' ')}`,
    `connect-src ${csp.CONNECT_SRC.join(' ')}`,
    `frame-src ${csp.FRAME_SRC.join(' ')}`,
    `object-src ${csp.OBJECT_SRC.join(' ')}`,
    `base-uri ${csp.BASE_URI.join(' ')}`,
    `form-action ${csp.FORM_ACTION.join(' ')}`,
    `frame-ancestors ${csp.FRAME_ANCESTORS.join(' ')}`,
  ]

  if (csp.UPGRADE_INSECURE_REQUESTS) {
    directives.push('upgrade-insecure-requests')
  }

  return directives.join('; ')
}

/**
 * Generate Permissions Policy header value
 */
export function generatePermissionsPolicyHeader(): string {
  const policy = SECURITY_CONFIG.PERMISSIONS_POLICY
  
  return Object.entries(policy)
    .map(([feature, allowlist]) => {
      if (allowlist.length === 0) {
        return `${feature}=()`
      }
      return `${feature}=(${allowlist.join(' ')})`
    })
    .join(', ')
}

/**
 * Generate HSTS header value
 */
export function generateHSTSHeader(): string {
  const hsts = SECURITY_CONFIG.HSTS
  
  let header = `max-age=${hsts.MAX_AGE}`
  
  if (hsts.INCLUDE_SUBDOMAINS) {
    header += '; includeSubDomains'
  }
  
  if (hsts.PRELOAD) {
    header += '; preload'
  }
  
  return header
}

/**
 * Check if a URL is allowed by CORS policy
 */
export function isAllowedOrigin(origin: string): boolean {
  return SECURITY_CONFIG.ALLOWED_ORIGINS.some(allowed => {
    if (allowed === '*') return true
    if (allowed === origin) return true
    
    // Allow subdomains if specified with wildcard
    if (allowed.startsWith('*.')) {
      const domain = allowed.slice(2)
      return origin.endsWith(domain)
    }
    
    return false
  })
}

/**
 * Security configuration for different environments
 */
export const ENVIRONMENT_SECURITY = {
  development: {
    ENFORCE_HTTPS: false,
    CSP_REPORT_ONLY: true,
    ALLOW_UNSAFE_INLINE: true,
    DISABLE_HSTS: true,
  },
  
  staging: {
    ENFORCE_HTTPS: true,
    CSP_REPORT_ONLY: true,
    ALLOW_UNSAFE_INLINE: false,
    DISABLE_HSTS: false,
  },
  
  production: {
    ENFORCE_HTTPS: true,
    CSP_REPORT_ONLY: false,
    ALLOW_UNSAFE_INLINE: false,
    DISABLE_HSTS: false,
  },
} as const

/**
 * Get security configuration for current environment
 */
export function getEnvironmentSecurity() {
  const env = process.env.NODE_ENV as keyof typeof ENVIRONMENT_SECURITY
  return ENVIRONMENT_SECURITY[env] || ENVIRONMENT_SECURITY.development
}

/**
 * Validate security configuration
 */
export function validateSecurityConfig(): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  
  // Check required environment variables
  if (SECURITY_CONFIG.ENFORCE_HTTPS && !process.env.NEXTAUTH_URL?.startsWith('https://')) {
    errors.push('NEXTAUTH_URL must use HTTPS in production')
  }
  
  if (!process.env.NEXTAUTH_SECRET) {
    errors.push('NEXTAUTH_SECRET is required')
  }
  
  if (process.env.NEXTAUTH_SECRET && process.env.NEXTAUTH_SECRET.length < 32) {
    errors.push('NEXTAUTH_SECRET should be at least 32 characters long')
  }
  
  // Check Google OAuth configuration
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    errors.push('Google OAuth credentials are required')
  }
  
  return {
    valid: errors.length === 0,
    errors,
  }
}
