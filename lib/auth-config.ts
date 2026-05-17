export const JWT_ISSUER = 'neo-call'
export const JWT_AUDIENCE = 'neo-call-app'
export const JWT_ALGORITHM = 'HS256' as const

export const SESSION_TTL_SECONDS = 24 * 60 * 60
export const REMEMBER_ME_TTL_SECONDS = 30 * 24 * 60 * 60

export function getAuthCookieSettings() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/',
  }
}

export function isValidPasswordStrength(password: string): boolean {
  if (typeof password !== 'string') {
    return false
  }

  // Minimum 10 chars, with upper, lower, digit and symbol.
  if (password.length < 10) {
    return false
  }

  return /[a-z]/.test(password) && /[A-Z]/.test(password) && /\d/.test(password) && /[^A-Za-z0-9]/.test(password)
}

export function getPasswordPolicyMessage(): string {
  return 'Password must be at least 10 characters and include uppercase, lowercase, number, and special character.'
}

export function getRequiredJwtSecret(): string {
  const secret = process.env.JWT_SECRET

  if (!secret) {
    throw new Error('JWT_SECRET is required')
  }

  if (secret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters long')
  }

  return secret
}
