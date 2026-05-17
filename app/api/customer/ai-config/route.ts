import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import User from '@/lib/models/User'
import AIConfig from '@/lib/models/AIConfig'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'
import { resolveCustomerAccess } from '@/lib/subscription'

async function getCustomerUser(auth: AuthPayload) {
  const billingAccess = await resolveCustomerAccess(auth)
  if (billingAccess.error) {
    return { error: billingAccess.error }
  }

  const user = await User.findById(billingAccess.userId)
  if (!user) {
    return { error: NextResponse.json({ error: 'User not found' }, { status: 404 }) }
  }

  return { user }
}

function normalizeUrl(value: unknown): string {
  if (typeof value !== 'string') {
    return ''
  }

  const trimmed = value.trim()
  if (!trimmed) {
    return ''
  }

  try {
    const parsed = new URL(trimmed)
    return parsed.toString()
  } catch {
    throw new Error('Invalid URL format')
  }
}

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    const resolved = await getCustomerUser(authResult as AuthPayload)
    if (resolved.error) {
      return resolved.error
    }

    const user = resolved.user

    // Try to load AIConfig document for this user. If missing, create a default one.
    let config = await AIConfig.findOne({ userId: user._id })
    if (!config) {
      config = await AIConfig.create({ userId: user._id, companyDatabaseUrl: '', preferences: {} })
    }

    return NextResponse.json({
      companyDatabaseUrl: config.companyDatabaseUrl || '',
      preferences: config.preferences || {},
    })
  } catch (error) {
    console.error('Error fetching AI config:', error)
    return NextResponse.json({ error: 'Failed to fetch AI config' }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    const resolved = await getCustomerUser(authResult as AuthPayload)
    if (resolved.error) {
      return resolved.error
    }

    const user = resolved.user
    const body = await request.json()

    let currentConfig = await AIConfig.findOne({ userId: user._id })
    
    const update: any = {}
    if (Object.prototype.hasOwnProperty.call(body, 'companyDatabaseUrl')) {
      update.companyDatabaseUrl = normalizeUrl(body.companyDatabaseUrl)
    }

    if (Object.prototype.hasOwnProperty.call(body, 'preferences')) {
      update.preferences = { ...(currentConfig?.preferences || {}), ...(body.preferences || {}) }
    }

    // Upsert AIConfig for this user
    const config = await AIConfig.findOneAndUpdate(
      { userId: user._id },
      { $set: update },
      { new: true, upsert: true }
    )

    return NextResponse.json({
      success: true,
      companyDatabaseUrl: config?.companyDatabaseUrl || '',
      preferences: config?.preferences || {},
      message: 'AI configuration updated successfully',
    })
  } catch (error: any) {
    const message = error?.message === 'Invalid URL format' ? error.message : 'Failed to update AI config'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
