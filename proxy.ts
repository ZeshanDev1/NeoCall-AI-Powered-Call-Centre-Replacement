import { NextRequest, NextResponse } from 'next/server'
import { JWT_AUDIENCE, JWT_ISSUER } from '@/lib/auth-config'

const ADMIN_PAGE_PREFIX = '/admin'
const CUSTOMER_PAGE_PREFIX = '/customer'

const PROTECTED_API_PREFIXES = [
  '/api/admin',
  '/api/analytics',
  '/api/billing',
  '/api/call-history',
  '/api/customer',
  '/api/dashboard',
  '/api/knowledge-base',
  '/api/live-monitoring',
  '/api/live-transcript',
]

const CUSTOMER_API_PREFIXES = [
  '/api/analytics',
  '/api/billing',
  '/api/call-history',
  '/api/customer',
  '/api/dashboard',
  '/api/knowledge-base',
  '/api/live-monitoring',
  '/api/live-transcript',
]

type JwtPayload = {
  userId?: string
  role?: string
  email?: string
  exp?: number
  nbf?: number
  iss?: string
  aud?: string | string[]
}

function decodeBase64Url(value: string): string {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')

  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }

  return new TextDecoder().decode(bytes)
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    return false
  }

  let mismatch = 0
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a[i] ^ b[i]
  }

  return mismatch === 0
}

async function verifyJwtHs256(token: string, secret: string): Promise<JwtPayload | null> {
  const parts = token.split('.')
  if (parts.length !== 3) {
    return null
  }

  const [headerPart, payloadPart, signaturePart] = parts

  let header: { alg?: string; typ?: string }
  let payload: JwtPayload

  try {
    header = JSON.parse(decodeBase64Url(headerPart))
    payload = JSON.parse(decodeBase64Url(payloadPart))
  } catch {
    return null
  }

  if (header.alg !== 'HS256') {
    return null
  }

  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )

  const signingInput = `${headerPart}.${payloadPart}`
  const expectedSignature = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(signingInput)))

  let actualSignature: Uint8Array
  try {
    const signatureBinary = atob(signaturePart.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(signaturePart.length / 4) * 4, '='))
    actualSignature = new Uint8Array(signatureBinary.length)
    for (let i = 0; i < signatureBinary.length; i += 1) {
      actualSignature[i] = signatureBinary.charCodeAt(i)
    }
  } catch {
    return null
  }

  if (!timingSafeEqual(expectedSignature, actualSignature)) {
    return null
  }

  const now = Math.floor(Date.now() / 1000)
  if (typeof payload.exp === 'number' && payload.exp <= now) {
    return null
  }

  if (typeof payload.nbf === 'number' && payload.nbf > now) {
    return null
  }

  if (payload.iss !== JWT_ISSUER) {
    return null
  }

  const audience = payload.aud
  if (typeof audience === 'string' && audience !== JWT_AUDIENCE) {
    return null
  }

  if (Array.isArray(audience) && !audience.includes(JWT_AUDIENCE)) {
    return null
  }

  if (!payload.userId || typeof payload.userId !== 'string') {
    return null
  }

  return payload
}

function getTokenFromRequest(request: NextRequest): string {
  const authHeader = request.headers.get('authorization')
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  if (bearerToken) {
    return bearerToken
  }

  return request.cookies.get('authToken')?.value ?? ''
}

function hasBearerToken(request: NextRequest): boolean {
  const authHeader = request.headers.get('authorization')
  return Boolean(authHeader?.startsWith('Bearer '))
}

function isStateChangingMethod(method: string): boolean {
  return method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE'
}

function isSameOriginRequest(request: NextRequest): boolean {
  const origin = request.headers.get('origin')
  if (!origin) {
    return false
  }

  return origin === request.nextUrl.origin
}

function isProtectedApiPath(pathname: string): boolean {
  return PROTECTED_API_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
}

function isCustomerApiPath(pathname: string): boolean {
  return CUSTOMER_API_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
}

function isAdminPath(pathname: string): boolean {
  return pathname === ADMIN_PAGE_PREFIX || pathname.startsWith(`${ADMIN_PAGE_PREFIX}/`)
}

function isCustomerPath(pathname: string): boolean {
  return pathname === CUSTOMER_PAGE_PREFIX || pathname.startsWith(`${CUSTOMER_PAGE_PREFIX}/`)
}

function redirectToLogin(request: NextRequest): NextResponse {
  const loginUrl = new URL('/auth/login', request.url)
  loginUrl.searchParams.set('redirect', request.nextUrl.pathname)
  return NextResponse.redirect(loginUrl)
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const protectedPage = isAdminPath(pathname) || isCustomerPath(pathname)
  const protectedApi = isProtectedApiPath(pathname)

  if (!protectedPage && !protectedApi) {
    return NextResponse.next()
  }

  const secret = process.env.JWT_SECRET
  if (!secret || secret.length < 32) {
    return protectedApi
      ? NextResponse.json({ error: 'Server auth misconfiguration' }, { status: 500 })
      : redirectToLogin(request)
  }

  const token = getTokenFromRequest(request)
  if (!token) {
    return protectedApi
      ? NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      : redirectToLogin(request)
  }

  const payload = await verifyJwtHs256(token, secret)
  if (!payload) {
    return protectedApi
      ? NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      : redirectToLogin(request)
  }

  if (protectedApi && isStateChangingMethod(request.method) && !hasBearerToken(request)) {
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
  }

  if (isAdminPath(pathname) || pathname.startsWith('/api/admin')) {
    if (payload.role !== 'admin') {
      return protectedApi
        ? NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        : redirectToLogin(request)
    }
  }

  if (isCustomerPath(pathname)) {
    if (payload.role !== 'customer') {
      return redirectToLogin(request)
    }
  }

  if (isCustomerApiPath(pathname) && payload.role !== 'customer') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/customer/:path*',
    '/api/admin/:path*',
    '/api/analytics/:path*',
    '/api/billing/:path*',
    '/api/call-history/:path*',
    '/api/customer/:path((?!ai-config/voice-cloning).*)',
    '/api/dashboard/:path*',
    '/api/knowledge-base/:path*',
    '/api/live-monitoring/:path*',
    '/api/live-transcript/:path*',
  ],
}