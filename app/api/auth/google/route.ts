import { randomBytes } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import * as jwt from 'jsonwebtoken'
import dbConnect from '@/lib/mongodb'
import Auth from '@/lib/models/Auth'
import User from '@/lib/models/User'
import {
  getAuthCookieSettings,
  getRequiredJwtSecret,
  JWT_ALGORITHM,
  JWT_AUDIENCE,
  JWT_ISSUER,
  REMEMBER_ME_TTL_SECONDS,
  SESSION_TTL_SECONDS,
} from '@/lib/auth-config'

type GoogleTokenInfo = {
  aud?: string
  sub?: string
  email?: string
  email_verified?: string | boolean
  name?: string
  given_name?: string
  family_name?: string
  picture?: string
  exp?: string
  iss?: string
}

function isEmailVerified(value: string | boolean | undefined): boolean {
  if (typeof value === 'boolean') {
    return value
  }

  return String(value || '').toLowerCase() === 'true'
}

function inferCompanyFromEmail(email: string): string {
  const domain = email.split('@')[1] || 'Company'
  const label = domain.split('.')[0] || 'Company'
  return label.charAt(0).toUpperCase() + label.slice(1)
}

async function verifyGoogleIdToken(idToken: string, clientId: string): Promise<GoogleTokenInfo> {
  const verifyUrl = new URL('https://oauth2.googleapis.com/tokeninfo')
  verifyUrl.searchParams.set('id_token', idToken)

  const response = await fetch(verifyUrl.toString(), {
    method: 'GET',
    cache: 'no-store',
  })

  if (!response.ok) {
    throw new Error('Google token verification failed')
  }

  const tokenInfo = (await response.json()) as GoogleTokenInfo

  if (!tokenInfo?.sub || !tokenInfo?.email) {
    throw new Error('Invalid Google token payload')
  }

  if (tokenInfo.aud !== clientId) {
    throw new Error('Invalid Google token audience')
  }

  if (!isEmailVerified(tokenInfo.email_verified)) {
    throw new Error('Google email is not verified')
  }

  const issuer = String(tokenInfo.iss || '')
  if (issuer !== 'accounts.google.com' && issuer !== 'https://accounts.google.com') {
    throw new Error('Invalid Google token issuer')
  }

  const exp = Number(tokenInfo.exp || 0)
  const now = Math.floor(Date.now() / 1000)
  if (!exp || exp <= now) {
    throw new Error('Google token expired')
  }

  return tokenInfo
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const idToken = typeof body?.credential === 'string' ? body.credential : ''
    const remember = !!body?.remember

    if (!idToken) {
      return NextResponse.json({ error: 'Google credential is required' }, { status: 400 })
    }

    const googleClientId = process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID
    if (!googleClientId) {
      return NextResponse.json({ error: 'Google sign-in is not configured' }, { status: 500 })
    }

    const tokenInfo = await verifyGoogleIdToken(idToken, googleClientId)
    const normalizedEmail = tokenInfo.email!.toLowerCase().trim()

    await dbConnect()

    const displayName = String(tokenInfo.name || tokenInfo.given_name || normalizedEmail.split('@')[0] || 'User').trim()
    const company = inferCompanyFromEmail(normalizedEmail)

    let auth = await Auth.findOne({ email: normalizedEmail }).populate('userId')
    let user = await User.findOne({ email: normalizedEmail })

    if (!user) {
      user = await User.create({
        email: normalizedEmail,
        name: displayName,
        company,
      })
    }

    if (!auth) {
      const generatedPassword = randomBytes(48).toString('hex')
      auth = await Auth.create({
        email: normalizedEmail,
        password: generatedPassword,
        role: 'customer',
        userId: user._id,
      })

      auth = await Auth.findById(auth._id).populate('userId')
    } else if (!(auth as any).userId) {
      auth.userId = user._id
      await auth.save()
      auth = await Auth.findById(auth._id).populate('userId')
    }

    if (!auth) {
      return NextResponse.json({ error: 'Unable to complete Google sign-in' }, { status: 500 })
    }

    const token = jwt.sign(
      {
        userId: auth._id,
        email: auth.email,
        role: auth.role,
      },
      getRequiredJwtSecret(),
      {
        algorithm: JWT_ALGORITHM,
        expiresIn: remember ? '30d' : '24h',
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        subject: String(auth._id),
      }
    )

    const response = NextResponse.json(
      {
        success: true,
        user: {
          id: auth._id,
          email: auth.email,
          role: auth.role,
          name: (auth as any).userId?.name || 'User',
        },
      },
      { status: 200 }
    )

    response.cookies.set({
      name: 'authToken',
      value: token,
      ...getAuthCookieSettings(),
      maxAge: remember ? REMEMBER_ME_TTL_SECONDS : SESSION_TTL_SECONDS,
    })

    return response
  } catch (error) {
    const message = String((error as any)?.message || 'Google sign-in failed')
    // Log full error in all environments so Vercel function logs show the real cause
    console.error('[Google auth] error:', message, error)

    const isTokenError =
      message.includes('token') ||
      message.includes('audience') ||
      message.includes('issuer') ||
      message.includes('email is not verified')

    const isMissingConfig =
      message.includes('MONGODB_URI') ||
      message.includes('JWT_SECRET') ||
      message.includes('not configured')

    return NextResponse.json(
      {
        error: isTokenError
          ? 'Google sign-in failed'
          : isMissingConfig
          ? 'Server configuration error — check environment variables'
          : 'Google sign-in failed due to server error',
        details: process.env.NODE_ENV !== 'production' ? message : undefined,
      },
      { status: isTokenError ? 401 : 500 }
    )
  }
}
