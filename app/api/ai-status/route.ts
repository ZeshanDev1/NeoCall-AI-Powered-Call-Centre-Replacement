import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/authMiddleware'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    const baseUrl = process.env.AI_URL || process.env.NEXT_PUBLIC_AI_URL
    const apiKey = process.env.AI_KEY || process.env.NEXT_PUBLIC_AI_KEY

    if (!baseUrl || !apiKey) {
      return NextResponse.json({ status: 'offline', error: 'Calling server not configured' })
    }

    const statusUrl = `${baseUrl.replace(/\/$/, '')}/api/status`

    const response = await fetch(statusUrl, {
      method: 'GET',
      headers: {
        'x-api-key': apiKey,
        'Authorization': `Bearer ${apiKey}`,
        'Accept': 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000), // 5 second timeout
    })

    if (response.ok) {
      const data = await response.json()
      return NextResponse.json({
        status: data.status === 'online' ? 'online' : 'offline',
        started_at: data.started_at,
        last_checked: new Date().toISOString(),
      })
    } else {
      return NextResponse.json({
        status: 'offline',
        error: `Server responded with ${response.status}`,
        last_checked: new Date().toISOString(),
      })
    }
  } catch (error: any) {
    console.error('AI status check error:', error)
    return NextResponse.json({
      status: 'offline',
      error: error.message || 'Failed to check AI status',
      last_checked: new Date().toISOString(),
    })
  }
}