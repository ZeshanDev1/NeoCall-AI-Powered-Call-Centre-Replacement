import { NextRequest, NextResponse } from 'next/server'
import * as jwt from 'jsonwebtoken'
import { getRequiredJwtSecret, JWT_ALGORITHM, JWT_AUDIENCE, JWT_ISSUER } from '@/lib/auth-config'

export interface AuthPayload {
  userId: string
  email?: string
  role?: string
}

export function requireAuth(request: NextRequest): AuthPayload | NextResponse {
  const bearer = request.headers.get('authorization')
  const bearerToken = bearer?.startsWith('Bearer ') ? bearer.slice(7) : ''
  const cookieToken = request.cookies.get('authToken')?.value
  const token = bearerToken || cookieToken

  if (!token) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const secret = getRequiredJwtSecret()
    const decoded = jwt.verify(token, secret, {
      algorithms: [JWT_ALGORITHM],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      clockTolerance: 5,
    }) as jwt.JwtPayload
    const userId = typeof decoded.userId === 'string' ? decoded.userId : ''

    if (!userId) {
      return NextResponse.json({ error: 'Invalid token payload' }, { status: 401 })
    }

    return {
      userId,
      email: typeof decoded.email === 'string' ? decoded.email : undefined,
      role: typeof decoded.role === 'string' ? decoded.role : undefined,
    }
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('Token verification failed:', error)
    }
    return NextResponse.json({ error: 'Invalid or expired token' }, { status: 401 })
  }
}
