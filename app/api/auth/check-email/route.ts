import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import Auth from '@/lib/models/Auth'

export async function POST(request: NextRequest) {
  try {
    const { email } = await request.json()

    if (!email || typeof email !== 'string') {
      return NextResponse.json({ error: 'Valid email is required' }, { status: 400 })
    }

    await dbConnect()
    const normalizedEmail = email.toLowerCase().trim()
    const existingAuth = await Auth.findOne({ email: normalizedEmail })

    return NextResponse.json(
      {
        available: !existingAuth,
      },
      { status: 200 }
    )
  } catch (error) {
    console.error('Check email error:', error)
    return NextResponse.json({ error: 'Failed to check email availability' }, { status: 500 })
  }
}
