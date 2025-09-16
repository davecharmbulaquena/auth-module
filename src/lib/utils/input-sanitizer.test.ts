/**
 * Unit tests for InputSanitizer
 */

import { 
  InputSanitizer, 
  inputSanitizer,
  sanitizeString,
  sanitizeEmail,
  sanitizePassword,
  sanitizeName,
  validateEmail,
  validatePassword,
  validateName,
  sanitizeForSecurity 
} from './input-sanitizer'

describe('InputSanitizer', () => {
  describe('Singleton Pattern', () => {
    it('should return the same instance', () => {
      const instance1 = InputSanitizer.getInstance()
      const instance2 = InputSanitizer.getInstance()
      
      expect(instance1).toBe(instance2)
    })
  })

  describe('String Sanitization', () => {
    it('should sanitize basic strings', () => {
      const result = sanitizeString('  Hello World  ')
      expect(result).toBe('Hello World')
    })

    it('should escape HTML by default', () => {
      const result = sanitizeString('<script>alert("xss")</script>')
      expect(result).not.toContain('<script>')
      expect(result).toContain('&lt;script&gt;')
    })

    it('should respect max length', () => {
      const result = sanitizeString('This is a very long string', { maxLength: 10 })
      expect(result).toBe('This is a ')
      expect(result.length).toBe(10)
    })

    it('should remove special characters when requested', () => {
      const result = sanitizeString('Hello<>&\'"World', { removeSpecialChars: true })
      expect(result).toBe('HelloWorld')
    })

    it('should apply allowed characters filter', () => {
      const result = sanitizeString('Hello123!@#', { allowedChars: /a-zA-Z0-9/ })
      expect(result).toBe('Hello123')
    })

    it('should apply custom sanitizer', () => {
      const result = sanitizeString('hello world', {
        customSanitizer: (input) => input.toUpperCase()
      })
      expect(result).toBe('HELLO WORLD')
    })
  })

  describe('Email Sanitization', () => {
    it('should sanitize valid emails', () => {
      const result = sanitizeEmail('  TEST@EXAMPLE.COM  ')
      expect(result).toBe('test@example.com')
    })

    it('should handle invalid inputs', () => {
      expect(sanitizeEmail(null)).toBe('')
      expect(sanitizeEmail(undefined)).toBe('')
      expect(sanitizeEmail('')).toBe('')
    })

    it('should remove invalid characters', () => {
      const result = sanitizeEmail('test<>@example.com')
      expect(result).toBe('test@example.com')
    })

    it('should respect email length limits', () => {
      const longEmail = 'a'.repeat(250) + '@example.com'
      const result = sanitizeEmail(longEmail)
      expect(result.length).toBeLessThanOrEqual(254)
    })
  })

  describe('Password Sanitization', () => {
    it('should sanitize passwords minimally', () => {
      const result = sanitizePassword('  MyPassword123!  ')
      expect(result).toBe('MyPassword123!')
    })

    it('should preserve special characters', () => {
      const password = 'P@ssw0rd!#$%'
      const result = sanitizePassword(password)
      expect(result).toBe(password)
    })

    it('should handle invalid inputs', () => {
      expect(sanitizePassword(null)).toBe('')
      expect(sanitizePassword(undefined)).toBe('')
    })

    it('should respect password length limits', () => {
      const longPassword = 'a'.repeat(200)
      const result = sanitizePassword(longPassword)
      expect(result.length).toBeLessThanOrEqual(128)
    })
  })

  describe('Name Sanitization', () => {
    it('should sanitize names properly', () => {
      const result = sanitizeName('  John  Doe  ')
      expect(result).toBe('John Doe')
    })

    it('should allow valid name characters', () => {
      const result = sanitizeName("Mary O'Connor-Smith")
      expect(result).toBe("Mary O'Connor-Smith")
    })

    it('should remove invalid characters', () => {
      const result = sanitizeName('John<script>alert()</script>Doe')
      expect(result).toBe('JohnDoe')
    })

    it('should normalize multiple spaces', () => {
      const result = sanitizeName('John     Doe')
      expect(result).toBe('John Doe')
    })
  })

  describe('Email Validation', () => {
    it('should validate correct emails', () => {
      const result = validateEmail('test@example.com')
      expect(result.isValid).toBe(true)
      expect(result.sanitizedValue).toBe('test@example.com')
      expect(result.errors).toHaveLength(0)
    })

    it('should reject invalid emails', () => {
      const result = validateEmail('invalid-email')
      expect(result.isValid).toBe(false)
      expect(result.errors.length).toBeGreaterThan(0)
    })

    it('should reject empty emails', () => {
      const result = validateEmail('')
      expect(result.isValid).toBe(false)
      expect(result.errors).toContain('This field is required')
    })

    it('should handle edge cases', () => {
      expect(validateEmail(null).isValid).toBe(false)
      expect(validateEmail(undefined).isValid).toBe(false)
    })
  })

  describe('Password Validation', () => {
    it('should validate strong passwords', () => {
      const result = validatePassword('MyStr0ng!Password')
      expect(result.isValid).toBe(true)
      expect(result.errors).toHaveLength(0)
    })

    it('should reject weak passwords', () => {
      const result = validatePassword('weak')
      expect(result.isValid).toBe(false)
      expect(result.errors.length).toBeGreaterThan(0)
    })

    it('should require minimum length', () => {
      const result = validatePassword('Sh0rt!')
      expect(result.isValid).toBe(false)
      expect(result.errors.some(e => e.includes('8 characters'))).toBe(true)
    })

    it('should require uppercase letters', () => {
      const result = validatePassword('lowercase123!')
      expect(result.isValid).toBe(false)
      expect(result.errors.some(e => e.includes('uppercase'))).toBe(true)
    })

    it('should require lowercase letters', () => {
      const result = validatePassword('UPPERCASE123!')
      expect(result.isValid).toBe(false)
      expect(result.errors.some(e => e.includes('lowercase'))).toBe(true)
    })

    it('should require numbers', () => {
      const result = validatePassword('NoNumbers!')
      expect(result.isValid).toBe(false)
      expect(result.errors.some(e => e.includes('number'))).toBe(true)
    })

    it('should require special characters', () => {
      const result = validatePassword('NoSpecial123')
      expect(result.isValid).toBe(false)
      expect(result.errors.some(e => e.includes('special character'))).toBe(true)
    })

    it('should reject common passwords', () => {
      const result = validatePassword('Password123!')
      expect(result.isValid).toBe(false)
      expect(result.errors.some(e => e.includes('too common'))).toBe(true)
    })
  })

  describe('Name Validation', () => {
    it('should validate proper names', () => {
      const result = validateName('John Doe')
      expect(result.isValid).toBe(true)
      expect(result.errors).toHaveLength(0)
    })

    it('should reject very short names', () => {
      const result = validateName('J')
      expect(result.isValid).toBe(false)
      expect(result.errors.some(e => e.includes('2 characters'))).toBe(true)
    })

    it('should reject names with too many special characters', () => {
      const result = validateName("J-o-h-n'-D-o-e'")
      expect(result.isValid).toBe(false)
      expect(result.errors.some(e => e.includes('too many special characters'))).toBe(true)
    })

    it('should allow reasonable special characters', () => {
      const result = validateName("Mary O'Connor-Smith")
      expect(result.isValid).toBe(true)
    })
  })

  describe('Form Data Sanitization', () => {
    it('should sanitize and validate form data', () => {
      const formData = {
        name: '  John Doe  ',
        email: '  TEST@EXAMPLE.COM  ',
        message: 'Hello <script>alert()</script> World'
      }

      const rules = {
        name: { required: true, minLength: 2, maxLength: 100 },
        email: { required: true, maxLength: 254 },
        message: { required: true, minLength: 5, maxLength: 1000 }
      }

      const result = inputSanitizer.sanitizeFormData(formData, rules)

      expect(result.isValid).toBe(true)
      expect(result.sanitizedData.name).toBe('John Doe')
      expect(result.sanitizedData.email).toBe('test@example.com')
      expect(result.sanitizedData.message).toContain('Hello')
      expect(result.sanitizedData.message).not.toContain('<script>')
    })

    it('should collect validation errors', () => {
      const formData = {
        name: '',
        email: 'invalid-email',
        message: 'Hi'
      }

      const rules = {
        name: { required: true },
        email: { required: true },
        message: { required: true, minLength: 10 }
      }

      const result = inputSanitizer.sanitizeFormData(formData, rules)

      expect(result.isValid).toBe(false)
      expect(result.errors.name).toContain('This field is required')
      expect(result.errors.message).toContain('Minimum length is 10 characters')
    })
  })

  describe('Security Sanitization', () => {
    it('should remove SQL injection patterns', () => {
      const malicious = "'; DROP TABLE users; --"
      const result = inputSanitizer.sanitizeSqlInput(malicious)
      expect(result).not.toContain('DROP')
      expect(result).not.toContain('--')
    })

    it('should remove XSS patterns', () => {
      const malicious = '<script>alert("xss")</script><iframe src="evil.com"></iframe>'
      const result = inputSanitizer.sanitizeXssInput(malicious)
      expect(result).not.toContain('<script>')
      expect(result).not.toContain('<iframe>')
    })

    it('should apply comprehensive security sanitization', () => {
      const malicious = '<script>alert("xss")</script>; DROP TABLE users; --'
      const result = sanitizeForSecurity(malicious)
      expect(result).not.toContain('<script>')
      expect(result).not.toContain('DROP')
      expect(result).not.toContain('--')
    })
  })

  describe('URL Sanitization', () => {
    it('should sanitize valid URLs', () => {
      const result = inputSanitizer.sanitizeUrl('https://example.com/path?param=value')
      expect(result).toBe('https://example.com/path?param=value')
    })

    it('should reject invalid URLs', () => {
      const result = inputSanitizer.sanitizeUrl('not-a-url')
      expect(result).toBe('')
    })

    it('should reject non-HTTP protocols', () => {
      const result = inputSanitizer.sanitizeUrl('javascript:alert("xss")')
      expect(result).toBe('')
    })

    it('should handle malformed URLs', () => {
      const result = inputSanitizer.sanitizeUrl('http://[invalid')
      expect(result).toBe('')
    })
  })

  describe('Phone Number Sanitization', () => {
    it('should sanitize phone numbers', () => {
      const result = inputSanitizer.sanitizePhoneNumber('  +1 (555) 123-4567  ')
      expect(result).toBe('+1 (555) 123-4567')
    })

    it('should remove invalid characters', () => {
      const result = inputSanitizer.sanitizePhoneNumber('+1-555-123-4567abc')
      expect(result).toBe('+1-555-123-4567')
    })

    it('should normalize spaces', () => {
      const result = inputSanitizer.sanitizePhoneNumber('+1   555   123   4567')
      expect(result).toBe('+1 555 123 4567')
    })
  })

  describe('Edge Cases', () => {
    it('should handle null and undefined inputs', () => {
      expect(sanitizeString(null)).toBe('')
      expect(sanitizeString(undefined)).toBe('')
      expect(sanitizeEmail(null)).toBe('')
      expect(sanitizePassword(undefined)).toBe('')
    })

    it('should handle empty strings', () => {
      expect(sanitizeString('')).toBe('')
      expect(sanitizeEmail('')).toBe('')
      expect(sanitizePassword('')).toBe('')
    })

    it('should handle non-string inputs', () => {
      expect(sanitizeString(123 as any)).toBe('')
      expect(sanitizeEmail([] as any)).toBe('')
      expect(sanitizePassword({} as any)).toBe('')
    })
  })
})
