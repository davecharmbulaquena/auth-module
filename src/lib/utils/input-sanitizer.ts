/**
 * Input sanitization and validation utilities
 * Provides comprehensive input cleaning and validation for security
 */

import DOMPurify from 'isomorphic-dompurify'
import validator from 'validator'

export interface SanitizationOptions {
  allowHtml?: boolean
  maxLength?: number
  trimWhitespace?: boolean
  removeSpecialChars?: boolean
  allowedChars?: RegExp
  customSanitizer?: (input: string) => string
}

export interface ValidationRule {
  required?: boolean
  minLength?: number
  maxLength?: number
  pattern?: RegExp
  customValidator?: (value: string) => boolean | string
  sanitize?: boolean
}

export interface ValidationResult {
  isValid: boolean
  sanitizedValue: string
  errors: string[]
}

/**
 * Input Sanitizer class for cleaning and validating user inputs
 */
export class InputSanitizer {
  private static instance: InputSanitizer

  private constructor() {}

  static getInstance(): InputSanitizer {
    if (!InputSanitizer.instance) {
      InputSanitizer.instance = new InputSanitizer()
    }
    return InputSanitizer.instance
  }

  /**
   * Sanitize a string input
   */
  sanitizeString(
    input: string | null | undefined,
    options: SanitizationOptions = {}
  ): string {
    if (!input || typeof input !== 'string') {
      return ''
    }

    let sanitized = input

    // Trim whitespace by default
    if (options.trimWhitespace !== false) {
      sanitized = sanitized.trim()
    }

    // Apply max length limit
    if (options.maxLength && sanitized.length > options.maxLength) {
      sanitized = sanitized.substring(0, options.maxLength)
    }

    // Remove or escape HTML
    if (options.allowHtml) {
      // Use DOMPurify to clean HTML while preserving safe tags
      sanitized = DOMPurify.sanitize(sanitized, {
        ALLOWED_TAGS: ['b', 'i', 'em', 'strong', 'p', 'br'],
        ALLOWED_ATTR: [],
      })
    } else {
      // Escape HTML entities
      sanitized = validator.escape(sanitized)
    }

    // Remove special characters if requested
    if (options.removeSpecialChars) {
      sanitized = sanitized.replace(/[<>'"&]/g, '')
    }

    // Apply allowed characters filter
    if (options.allowedChars) {
      sanitized = sanitized.replace(new RegExp(`[^${options.allowedChars.source}]`, 'g'), '')
    }

    // Apply custom sanitizer
    if (options.customSanitizer) {
      sanitized = options.customSanitizer(sanitized)
    }

    return sanitized
  }

  /**
   * Sanitize email input
   */
  sanitizeEmail(email: string | null | undefined): string {
    if (!email || typeof email !== 'string') {
      return ''
    }

    return this.sanitizeString(email, {
      maxLength: 254, // RFC 5321 limit
      trimWhitespace: true,
      removeSpecialChars: false,
      allowedChars: /a-zA-Z0-9@._+-/,
    }).toLowerCase()
  }

  /**
   * Sanitize password input (minimal sanitization to preserve special chars)
   */
  sanitizePassword(password: string | null | undefined): string {
    if (!password || typeof password !== 'string') {
      return ''
    }

    // Only trim and apply length limits for passwords
    return this.sanitizeString(password, {
      maxLength: 128,
      trimWhitespace: true,
      allowHtml: false,
      removeSpecialChars: false,
    })
  }

  /**
   * Sanitize name input
   */
  sanitizeName(name: string | null | undefined): string {
    if (!name || typeof name !== 'string') {
      return ''
    }

    return this.sanitizeString(name, {
      maxLength: 100,
      trimWhitespace: true,
      allowHtml: false,
      allowedChars: /a-zA-Z0-9\s\-'./,
      customSanitizer: (input) => {
        // Remove multiple consecutive spaces
        return input.replace(/\s+/g, ' ')
      },
    })
  }

  /**
   * Sanitize URL input
   */
  sanitizeUrl(url: string | null | undefined): string {
    if (!url || typeof url !== 'string') {
      return ''
    }

    const sanitized = this.sanitizeString(url, {
      maxLength: 2048,
      trimWhitespace: true,
      allowHtml: false,
    })

    // Validate URL format and ensure it's safe
    if (validator.isURL(sanitized, {
      protocols: ['http', 'https'],
      require_protocol: true,
    })) {
      return sanitized
    }

    return ''
  }

  /**
   * Sanitize phone number input
   */
  sanitizePhoneNumber(phone: string | null | undefined): string {
    if (!phone || typeof phone !== 'string') {
      return ''
    }

    return this.sanitizeString(phone, {
      maxLength: 20,
      trimWhitespace: true,
      allowHtml: false,
      allowedChars: /0-9+\-\s\(\)/,
      customSanitizer: (input) => {
        // Remove extra spaces and normalize format
        return input.replace(/\s+/g, ' ')
      },
    })
  }

  /**
   * Validate input against rules
   */
  validateInput(
    input: string | null | undefined,
    rules: ValidationRule
  ): ValidationResult {
    const errors: string[] = []
    let sanitizedValue = ''

    // Sanitize first if requested
    if (rules.sanitize !== false) {
      sanitizedValue = this.sanitizeString(input)
    } else {
      sanitizedValue = input || ''
    }

    // Required validation
    if (rules.required && !sanitizedValue) {
      errors.push('This field is required')
    }

    // Length validations
    if (rules.minLength && sanitizedValue.length < rules.minLength) {
      errors.push(`Minimum length is ${rules.minLength} characters`)
    }

    if (rules.maxLength && sanitizedValue.length > rules.maxLength) {
      errors.push(`Maximum length is ${rules.maxLength} characters`)
    }

    // Pattern validation
    if (rules.pattern && sanitizedValue && !rules.pattern.test(sanitizedValue)) {
      errors.push('Invalid format')
    }

    // Custom validation
    if (rules.customValidator && sanitizedValue) {
      const customResult = rules.customValidator(sanitizedValue)
      if (typeof customResult === 'string') {
        errors.push(customResult)
      } else if (!customResult) {
        errors.push('Invalid value')
      }
    }

    return {
      isValid: errors.length === 0,
      sanitizedValue,
      errors,
    }
  }

  /**
   * Validate email format
   */
  validateEmail(email: string | null | undefined): ValidationResult {
    const sanitizedEmail = this.sanitizeEmail(email)

    return this.validateInput(sanitizedEmail, {
      required: true,
      maxLength: 254,
      pattern: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
      customValidator: (value) => {
        if (!validator.isEmail(value)) {
          return 'Please enter a valid email address'
        }
        return true
      },
      sanitize: false, // Already sanitized
    })
  }

  /**
   * Validate password strength
   */
  validatePassword(password: string | null | undefined): ValidationResult {
    const sanitizedPassword = this.sanitizePassword(password)

    return this.validateInput(sanitizedPassword, {
      required: true,
      minLength: 8,
      maxLength: 128,
      customValidator: (value) => {
        const errors: string[] = []

        if (!/[a-z]/.test(value)) {
          errors.push('at least one lowercase letter')
        }
        if (!/[A-Z]/.test(value)) {
          errors.push('at least one uppercase letter')
        }
        if (!/[0-9]/.test(value)) {
          errors.push('at least one number')
        }
        if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(value)) {
          errors.push('at least one special character')
        }

        if (errors.length > 0) {
          return `Password must contain ${errors.join(', ')}`
        }

        // Check for common weak passwords
        const commonPasswords = [
          'password', '123456', 'password123', 'admin', 'qwerty',
          'letmein', 'welcome', 'monkey', '1234567890'
        ]

        if (commonPasswords.includes(value.toLowerCase())) {
          return 'Password is too common. Please choose a stronger password'
        }

        return true
      },
      sanitize: false, // Already sanitized
    })
  }

  /**
   * Validate name format
   */
  validateName(name: string | null | undefined): ValidationResult {
    const sanitizedName = this.sanitizeName(name)

    return this.validateInput(sanitizedName, {
      required: true,
      minLength: 1,
      maxLength: 100,
      pattern: /^[a-zA-Z\s\-'.]+$/,
      customValidator: (value) => {
        // Check for reasonable name format
        if (value.length < 2) {
          return 'Name must be at least 2 characters long'
        }

        // Check for excessive special characters
        const specialCharCount = (value.match(/[\-'.]/g) || []).length
        if (specialCharCount > value.length / 3) {
          return 'Name contains too many special characters'
        }

        return true
      },
      sanitize: false, // Already sanitized
    })
  }

  /**
   * Sanitize and validate form data
   */
  sanitizeFormData(
    formData: Record<string, any>,
    fieldRules: Record<string, ValidationRule>
  ): {
    isValid: boolean
    sanitizedData: Record<string, string>
    errors: Record<string, string[]>
  } {
    const sanitizedData: Record<string, string> = {}
    const errors: Record<string, string[]> = {}
    let isValid = true

    for (const [fieldName, rules] of Object.entries(fieldRules)) {
      const fieldValue = formData[fieldName]
      const result = this.validateInput(fieldValue, rules)

      sanitizedData[fieldName] = result.sanitizedValue
      
      if (!result.isValid) {
        errors[fieldName] = result.errors
        isValid = false
      }
    }

    return {
      isValid,
      sanitizedData,
      errors,
    }
  }

  /**
   * Remove SQL injection patterns
   */
  sanitizeSqlInput(input: string | null | undefined): string {
    if (!input || typeof input !== 'string') {
      return ''
    }

    // Remove common SQL injection patterns
    const sqlPatterns = [
      /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC|UNION|SCRIPT)\b)/gi,
      /(--|\/\*|\*\/|;|'|"|`)/g,
      /(\bOR\b|\bAND\b)\s+\d+\s*=\s*\d+/gi,
      /(\bOR\b|\bAND\b)\s+['"].*['"].*=/gi,
    ]

    let sanitized = input
    sqlPatterns.forEach(pattern => {
      sanitized = sanitized.replace(pattern, '')
    })

    return this.sanitizeString(sanitized)
  }

  /**
   * Remove XSS patterns
   */
  sanitizeXssInput(input: string | null | undefined): string {
    if (!input || typeof input !== 'string') {
      return ''
    }

    // Remove common XSS patterns
    const xssPatterns = [
      /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
      /<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi,
      /javascript:/gi,
      /on\w+\s*=/gi,
      /<img[^>]+src[^>]*>/gi,
      /<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi,
      /<embed\b[^<]*(?:(?!<\/embed>)<[^<]*)*<\/embed>/gi,
    ]

    let sanitized = input
    xssPatterns.forEach(pattern => {
      sanitized = sanitized.replace(pattern, '')
    })

    return DOMPurify.sanitize(sanitized)
  }

  /**
   * Comprehensive input sanitization for security
   */
  sanitizeForSecurity(input: string | null | undefined): string {
    if (!input || typeof input !== 'string') {
      return ''
    }

    // Apply all security sanitizations
    let sanitized = input
    sanitized = this.sanitizeSqlInput(sanitized)
    sanitized = this.sanitizeXssInput(sanitized)
    sanitized = this.sanitizeString(sanitized, {
      allowHtml: false,
      removeSpecialChars: false,
      maxLength: 1000,
    })

    return sanitized
  }
}

// Export singleton instance
export const inputSanitizer = InputSanitizer.getInstance()

// Convenience functions
export const sanitizeString = (input: string | null | undefined, options?: SanitizationOptions) =>
  inputSanitizer.sanitizeString(input, options)

export const sanitizeEmail = (email: string | null | undefined) =>
  inputSanitizer.sanitizeEmail(email)

export const sanitizePassword = (password: string | null | undefined) =>
  inputSanitizer.sanitizePassword(password)

export const sanitizeName = (name: string | null | undefined) =>
  inputSanitizer.sanitizeName(name)

export const validateEmail = (email: string | null | undefined) =>
  inputSanitizer.validateEmail(email)

export const validatePassword = (password: string | null | undefined) =>
  inputSanitizer.validatePassword(password)

export const validateName = (name: string | null | undefined) =>
  inputSanitizer.validateName(name)

export const sanitizeForSecurity = (input: string | null | undefined) =>
  inputSanitizer.sanitizeForSecurity(input)
