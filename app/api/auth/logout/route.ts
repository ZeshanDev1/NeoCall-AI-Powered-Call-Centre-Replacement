import { NextRequest, NextResponse } from 'next/server'
import { getAuthCookieSettings } from '@/lib/auth-config'

export async function POST(request: NextRequest) {
  try {
    // Create response to clear the auth cookie
    const response = NextResponse.json(
      {
        success: true,
        message: 'Logged out successfully',
      },
      { status: 200 }
    )

    // Clear the auth cookie
    response.cookies.set({
      name: 'authToken',
      value: '',
      ...getAuthCookieSettings(),
      maxAge: 0,
    })

    return response
  } catch (error) {
    console.error('Logout error:', error)
    return NextResponse.json({ error: 'Logout failed' }, { status: 500 })
  }
}
