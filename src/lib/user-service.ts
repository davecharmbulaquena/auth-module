// Simple in-memory user storage (in production, use a real database)
export interface User {
  id: string
  name: string
  email: string
  password: string // In production, this would be hashed
  createdAt: Date
}

// In-memory user database
const users: User[] = [
  // Pre-existing test user
  {
    id: '1',
    name: 'Test User',
    email: 'test@example.com',
    password: 'password', // In production, this would be hashed
    createdAt: new Date(),
  }
]

export class UserService {
  // Get all users (for debugging)
  static getAllUsers(): User[] {
    return users
  }

  // Find user by email
  static findUserByEmail(email: string): User | undefined {
    return users.find(user => user.email.toLowerCase() === email.toLowerCase())
  }

  // Find user by ID
  static findUserById(id: string): User | undefined {
    return users.find(user => user.id === id)
  }

  // Create a new user
  static createUser(userData: Omit<User, 'id' | 'createdAt'>): User {
    const newUser: User = {
      id: Date.now().toString(), // Simple ID generation
      ...userData,
      email: userData.email.toLowerCase(),
      createdAt: new Date(),
    }

    users.push(newUser)
    return newUser
  }

  // Verify user credentials
  static verifyCredentials(email: string, password: string): User | null {
    const user = this.findUserByEmail(email)
    
    if (!user) {
      return null
    }

    // In production, you would compare hashed passwords
    if (user.password === password) {
      return user
    }

    return null
  }

  // Check if email exists
  static emailExists(email: string): boolean {
    return !!this.findUserByEmail(email)
  }

  // Get user without password (for safe responses)
  static getSafeUser(user: User): Omit<User, 'password'> {
    const { password, ...safeUser } = user
    return safeUser
  }
}
