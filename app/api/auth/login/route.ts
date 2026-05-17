import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import Auth from '@/lib/models/Auth'
import User from '@/lib/models/User'
import * as jwt from 'jsonwebtoken'
import { ensureAdminCredentialsInAtlas, isConfiguredAdminEmail } from '@/lib/admin-auth'
import {
  getAuthCookieSettings,
  getRequiredJwtSecret,
  JWT_ALGORITHM,
  JWT_AUDIENCE,
  JWT_ISSUER,
  REMEMBER_ME_TTL_SECONDS,
  SESSION_TTL_SECONDS,
} from '@/lib/auth-config'
import { clearLoginFailures, getRateLimitKey, isLoginBlocked, recordLoginFailure } from '@/lib/auth-rate-limit'

void User

export async function POST(request: NextRequest) {
  try {
    await dbConnect()

    const body = await request.json()
    const { email, password, remember } = body
    const normalizedEmail = typeof email === 'string' ? email.toLowerCase().trim() : ''
    const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    const rateLimitKey = getRateLimitKey(normalizedEmail || 'unknown', clientIp)

    // Validate input
    if (!normalizedEmail || !password) {
      return NextResponse.json(
        { error: 'Email and password are required' },
        { status: 400 }
      )
    }

    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      return NextResponse.json(
        { error: 'Invalid email or password' },
        { status: 401 }
      )
    }

    const rateLimitStatus = isLoginBlocked(rateLimitKey)
    if (rateLimitStatus.blocked) {
      return NextResponse.json(
        { error: 'Too many login attempts. Please try again later.' },
        {
          status: 429,
          headers: {
            'Retry-After': String(rateLimitStatus.retryAfterSeconds || 60),
          },
        }
      )
    }

    if (isConfiguredAdminEmail(normalizedEmail)) {
      await ensureAdminCredentialsInAtlas()
    }

    // Find user by email
    const user = await Auth.findOne({ email: normalizedEmail }).populate('userId')

    if (!user) {
      recordLoginFailure(rateLimitKey)
      return NextResponse.json(
        { error: 'Invalid email or password' },
        { status: 401 }
      )
    }

    // Compare password
    const isValidPassword = await user.comparePassword(password)

    if (!isValidPassword) {
      recordLoginFailure(rateLimitKey)
      return NextResponse.json(
        { error: 'Invalid email or password' },
        { status: 401 }
      )
    }

    clearLoginFailures(rateLimitKey)

    // Generate JWT token
    const tokenExpiry = remember ? '30d' : '24h'
    const token = jwt.sign(
      {
        userId: user._id,
        email: user.email,
        role: user.role,
      },
      getRequiredJwtSecret(),
      {
        algorithm: JWT_ALGORITHM,
        expiresIn: tokenExpiry,
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        subject: String(user._id),
      }
    )

    // Create response with cookie
    const response = NextResponse.json(
      {
        success: true,
        user: {
          id: user._id,
          email: user.email,
          role: user.role,
          name: user.userId?.name || 'User',
        },
      },
      { status: 200 }
    )

    // Set secure cookie
    // Cookie max age in seconds (30 days vs 24 hours)
    const cookieMaxAge = remember ? REMEMBER_ME_TTL_SECONDS : SESSION_TTL_SECONDS
    response.cookies.set({
      name: 'authToken',
      value: token,
      ...getAuthCookieSettings(),
      maxAge: cookieMaxAge,
    })

    return response
  } catch (error) {
    console.error('Login error:', error)
    return NextResponse.json({ error: 'Login failed' }, { status: 500 })
  }
}
